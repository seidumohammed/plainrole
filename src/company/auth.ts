import "server-only";
import { APIError } from "better-auth/api";
import { betterAuth } from "better-auth/minimal";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { oneLine } from "@/lib/text";

/** Closed unless switched on, so the live demonstration stays closed. */
export const areaIsOpen = () => process.env.COMPANY_AREA === "on";

export const siteUrl = () => process.env.SITE_URL ?? "http://localhost:5690";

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
  const secret = process.env.BETTER_AUTH_SECRET;
  const live = siteUrl().startsWith("https:");
  if (!secret || secret.length < 32 || (live && secret.startsWith("only-for")))
    throw new Error("BETTER_AUTH_SECRET needs 32 or more private characters");
  return betterAuth({
    appName: "Plainrole",
    baseURL: siteUrl(),
    secret,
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
    },
    databaseHooks: {
      user: {
        create: { before: async (user) => checkName(user) },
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
      },
    },
    advanced: { database: { generateId: "uuid" } },
    telemetry: { enabled: false },
  });
}

const store = globalThis as { plainroleAuth?: ReturnType<typeof createAuth> };

export const getAuth = () => (store.plainroleAuth ??= createAuth());
