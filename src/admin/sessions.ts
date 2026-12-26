import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, inArray, lt, sql } from "drizzle-orm";
import { refusedRule } from "@/company/errors";
import type { Database } from "@/db/client";
import { adminEvents, adminSessions } from "@/db/schema";
import { passwordFits, type Admin } from "./admins";
import { findStep } from "./code";

export const HOURS = 12;

/** Includes the password's fingerprint, so a new password ends old sessions. */
const fingerprint = (token: string, admin: Admin) =>
  createHash("sha256").update(`${token} ${admin.hash}`).digest("base64url");

/**
 * Checks all three answers, and returns a token for the cookie. Null never
 * says which answer was wrong.
 */
export async function startSession(
  db: Database,
  admins: Admin[],
  given: { name: string; password: string; code: string },
  now = new Date(),
): Promise<string | null> {
  const admin = admins.find(
    ({ name }) => name.toLowerCase() === given.name.toLowerCase(),
  );
  // An unknown name takes as long as a known one.
  const fits = await passwordFits(admin ?? admins[0]!, given.password);
  const step = admin && findStep(admin.secret, given.code, now);
  if (!admin || !fits || !step) return null;
  const token = randomBytes(32).toString("base64url");
  try {
    await db.transaction(async (tx) => {
      await tx.insert(adminSessions).values({
        tokenHash: fingerprint(token, admin),
        admin: admin.name,
        codeStep: step,
        expiresAt: sql`now() + make_interval(hours => ${HOURS}::int)`,
      });
      await tx
        .insert(adminEvents)
        .values({ admin: admin.name, action: "signed_in" });
      await tx
        .delete(adminSessions)
        .where(lt(adminSessions.expiresAt, sql`now() - interval '1 day'`));
    });
  } catch (error) {
    // Somebody who looked over a shoulder cannot use the same code again.
    if (refusedRule(error) === "admin_sessions_code_once") return null;
    throw error;
  }
  return token;
}

/** The administrator's name, or null. Asks who is still in the settings. */
export async function findSession(
  db: Database,
  admins: Admin[],
  token: string,
): Promise<string | null> {
  if (admins.length === 0 || !token) return null;
  const [found] = await db
    .select({ admin: adminSessions.admin })
    .from(adminSessions)
    .where(
      and(
        inArray(
          adminSessions.tokenHash,
          admins.map((admin) => fingerprint(token, admin)),
        ),
        gt(adminSessions.expiresAt, sql`now()`),
      ),
    );
  return found?.admin ?? null;
}

/** The row stays for a day, so the code that opened it cannot be used again. */
export async function endSession(db: Database, admins: Admin[], token: string) {
  for (const admin of admins)
    await db
      .update(adminSessions)
      .set({ expiresAt: sql`now()` })
      .where(eq(adminSessions.tokenHash, fingerprint(token, admin)));
}
