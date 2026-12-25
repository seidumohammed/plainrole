import "server-only";
import { eq } from "drizzle-orm";
import { APIError } from "better-auth/api";
import { betterAuth } from "better-auth/minimal";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import type { EmailKind } from "@/db/schema";
import {
  alreadyHereMessage,
  confirmMessage,
  passwordChangedMessage,
  resetMessage,
  type Message,
} from "@/email/messages";
import { addEmail } from "@/email/outbox";
import { chooseSend } from "@/email/send";
import { wakeWorker } from "@/email/worker";
import { siteSecret, siteUrl } from "@/lib/settings";
import { oneLine } from "@/lib/text";
import { findInvitation } from "./team";

/** Emails about an account always go to the address of that account. */
async function mail(kind: EmailKind, to: string, message: Message) {
  const id = await addEmail(getDb(), kind, to, message);
  if (id) wakeWorker();
  else console.warn(`An account email (${kind}) was not added: too many`);
}

const checkName = <T extends { name?: string }>(user: T) => {
  if (user.name === undefined) return { data: user };
  const name = oneLine(user.name);
  if (!name || name.length > 80)
    throw new APIError("BAD_REQUEST", {
      message: "Enter a name of 80 characters or fewer.",
    });
  return { data: { ...user, name } };
};

function createAuth() {
  // Accounts are no use without email, so stop here if it is not set up.
  chooseSend();
  return betterAuth({
    appName: "Plainrole",
    baseURL: siteUrl(),
    secret: siteSecret(),
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema,
      usePlural: true,
    }),
    // Sessions are read from the database on every request. Keeping a copy in
    // the cookie would be quicker, but would let a removed person stay a while.
    session: { cookieCache: { enabled: false } },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      // This also makes registering answer the same for a known address.
      requireEmailVerification: true,
      onExistingUserSignUp: ({ user }) =>
        mail(
          "already_here",
          user.email,
          alreadyHereMessage(`${siteUrl()}/forgot-password`),
        ),
      resetPasswordTokenExpiresIn: 3600,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, token }) =>
        mail(
          "reset_password",
          user.email,
          resetMessage(
            `${siteUrl()}/reset-password?token=${encodeURIComponent(token)}`,
          ),
        ),
      onPasswordReset: async ({ user }) => {
        // The link reached them, so the address is theirs.
        await getDb()
          .update(schema.users)
          .set({ emailVerified: true })
          .where(eq(schema.users.id, user.id));
        await mail(
          "password_changed",
          user.email,
          passwordChangedMessage(`${siteUrl()}/forgot-password`),
        );
      },
    },
    emailVerification: {
      expiresIn: 86_400,
      sendOnSignUp: true,
      sendVerificationEmail: async ({ user, url, token }) => {
        // Already confirmed by the invitation that brought them here.
        if (user.emailVerified) return;
        const link = new URL("/confirm", siteUrl());
        link.searchParams.set("token", token);
        const next = new URL(url).searchParams.get("callbackURL");
        const invited = next?.match(/^\/invite\/([\w-]+)$/)?.[1];
        if (invited) link.searchParams.set("invite", invited);
        await mail("confirm_address", user.email, confirmMessage(link.href));
      },
    },
    // A stolen copy of the database cannot be used to reset a password.
    verification: { storeIdentifier: "hashed" },
    // Not used by our pages, and it would change a password without telling.
    disabledPaths: ["/change-password"],
    databaseHooks: {
      user: {
        create: {
          before: async (user, context) => {
            const { data } = checkName(user);
            // An invitation is only ever sent by email. Having its link shows
            // that the address is theirs, so it need not be confirmed again.
            const token = context?.body?.invite;
            const invitation =
              typeof token === "string" &&
              (await findInvitation(getDb(), token));
            const emailVerified =
              !!invitation && invitation.email === user.email.toLowerCase();
            return { data: { ...data, emailVerified } };
          },
        },
        update: { before: async (user) => checkName(user) },
      },
    },
    // Counted for each visitor address, to slow down password guessing.
    rateLimit: {
      enabled: true,
      window: 60,
      max: 60,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 5 },
        "/request-password-reset": { window: 60, max: 3 },
        "/send-verification-email": { window: 60, max: 3 },
        "/reset-password": { window: 60, max: 5 },
      },
    },
    advanced: {
      database: { generateId: "uuid" },
      // Which header names the visitor depends on the host. It must be one that
      // a visitor cannot write themselves, or the limits above mean nothing.
      ipAddress: {
        ipAddressHeaders: [
          process.env.VISITOR_ADDRESS_HEADER ?? "x-forwarded-for",
        ],
      },
    },
    telemetry: { enabled: false },
  });
}

const store = globalThis as { plainroleAuth?: ReturnType<typeof createAuth> };

export const getAuth = () => (store.plainroleAuth ??= createAuth());

/** Whether a link for a new password still works. Does not use it up. */
export async function resetLinkWorks(token: string): Promise<boolean> {
  const { internalAdapter } = await getAuth().$context;
  const found = await internalAdapter.findVerificationValue(
    `reset-password:${token}`,
  );
  return !!found && found.expiresAt > new Date();
}
