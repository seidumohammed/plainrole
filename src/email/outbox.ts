/**
 * The list of waiting emails. An email is saved in the same database change as
 * the event that caused it, and sent afterwards. So a failed change sends
 * nothing, and a crash loses nothing.
 */
import { and, asc, count, eq, gt, lt, ne, notExists, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { emails, members, users, type EmailKind } from "@/db/schema";
import { LEASE_MINUTES, waitAfter } from "@/lib/worker";
import type { Message } from "./messages";
import { seal, unseal } from "./seal";

/** A database connection, or a change that is being made on one. */
export type Work = Pick<
  Database,
  "select" | "insert" | "update" | "delete" | "execute"
>;

/**
 * How long an email is still worth sending. A link that is about to stop
 * working is no use. Nothing goes past 20 hours, because the provider's
 * protection against repeats lasts 24.
 */
const HOURS_TO_TRY: Record<EmailKind, number> = {
  confirm_address: 12,
  already_here: 12,
  reset_password: 0.75,
  password_changed: 20,
  invitation: 20,
  confirm_application: 12,
  already_applied: 12,
  application_received: 20,
  cv_refused: 20,
  company_approved: 20,
  company_blocked: 20,
};

/** So nobody can fill a stranger's inbox. Their earlier emails still work. */
const MOST_IN_AN_HOUR = 5;
/** Somebody looking for work may apply for many jobs in one evening. */
const MOST_APPLICATIONS = 15;
const aboutApplying: EmailKind[] = [
  "confirm_application",
  "already_applied",
  "application_received",
  "cv_refused",
];

const KEEP_DAYS = 30;
const UNCONFIRMED_DAYS = 7;

/** Null when this person was sent too many of these in the last hour. */
export async function addEmail(
  work: Work,
  kind: EmailKind,
  recipient: string,
  message: Message,
  companyId?: string,
): Promise<string | null> {
  const [recent] = await work
    .select({ total: count() })
    .from(emails)
    .where(
      and(
        eq(emails.recipient, recipient),
        eq(emails.kind, kind),
        gt(emails.createdAt, sql`now() - interval '1 hour'`),
      ),
    );
  const most = aboutApplying.includes(kind)
    ? MOST_APPLICATIONS
    : MOST_IN_AN_HOUR;
  if (recent!.total >= most) return null;
  const id = crypto.randomUUID();
  await work.insert(emails).values({
    id,
    kind,
    recipient,
    companyId,
    sealed: seal(id, JSON.stringify(message)),
    giveUpAt: sql`now() + make_interval(mins => ${HOURS_TO_TRY[kind] * 60})`,
  });
  return id;
}

/** Stops an email that has not gone out yet. */
export async function cancelEmail(work: Work, id: string) {
  await work
    .update(emails)
    .set({ status: "cancelled", sealed: null, finishedAt: sql`now()` })
    .where(and(eq(emails.id, id), eq(emails.status, "waiting")));
}

export type Claimed = {
  id: string;
  recipient: string;
  attempts: number;
  tooLate: boolean;
  message: Message | null;
};

/**
 * Takes the next email that is due. Two servers never take the same one,
 * because "skip locked" passes over a row that another is taking. Taking it
 * also moves its next try into the future. If this server stops now, the email
 * becomes due again by itself.
 */
export async function claimEmail(db: Database): Promise<Claimed | null> {
  const next = db
    .select({ id: emails.id })
    .from(emails)
    .where(and(eq(emails.status, "waiting"), sql`${emails.nextTryAt} <= now()`))
    .orderBy(asc(emails.nextTryAt))
    .limit(1)
    .for("update", { skipLocked: true });
  const [row] = await db
    .update(emails)
    .set({
      attempts: sql`${emails.attempts} + 1`,
      nextTryAt: sql`now() + make_interval(mins => ${LEASE_MINUTES})`,
    })
    .where(eq(emails.id, sql`(${next})`))
    .returning({
      id: emails.id,
      recipient: emails.recipient,
      attempts: emails.attempts,
      sealed: emails.sealed,
      tooLate: sql<boolean>`${emails.giveUpAt} <= now()`,
    });
  if (!row) return null;
  const { sealed, ...rest } = row;
  let message: Message | null = null;
  try {
    message = JSON.parse(unseal(row.id, sealed!));
  } catch {
    // The site's secret was changed after this email was saved.
  }
  return { ...rest, message };
}

const stillWaiting = (id: string) =>
  and(eq(emails.id, id), eq(emails.status, "waiting"));

/** The text is wiped at the same moment, so old private links are not kept. */
export async function finishEmail(
  db: Database,
  id: string,
  result: "sent" | "failed",
  problem?: string,
) {
  await db
    .update(emails)
    .set({
      status: result,
      sealed: null,
      finishedAt: sql`now()`,
      problem: problem ?? null,
    })
    .where(stillWaiting(id));
}

export async function tryLater(
  db: Database,
  { id, attempts }: Pick<Claimed, "id" | "attempts">,
  problem: string,
  seconds = 0,
) {
  const wait = Math.max(waitAfter(attempts), Math.min(seconds, 6 * 3600));
  await db
    .update(emails)
    .set({ problem, nextTryAt: sql`now() + make_interval(secs => ${wait})` })
    // A slow answer must not undo what a later try has done.
    .where(and(stillWaiting(id), eq(emails.attempts, attempts)));
}

/** Milliseconds until the next email is due, or null when none is waiting. */
export async function nextDue(db: Database): Promise<number | null> {
  const [row] = await db
    .select({
      wait: sql<
        number | null
      >`(extract(epoch from min(${emails.nextTryAt}) - now()) * 1000)::float8`,
    })
    .from(emails)
    .where(eq(emails.status, "waiting"));
  return row!.wait === null ? null : Math.max(0, Math.ceil(row!.wait));
}

/** Deletes old records, and accounts whose address was never confirmed. */
export async function cleanUp(db: Database) {
  await db
    .delete(emails)
    .where(
      and(
        ne(emails.status, "waiting"),
        lt(emails.finishedAt, sql`now() - make_interval(days => ${KEEP_DAYS})`),
      ),
    );
  await db.delete(users).where(
    and(
      eq(users.emailVerified, false),
      lt(
        users.createdAt,
        sql`now() - make_interval(days => ${UNCONFIRMED_DAYS})`,
      ),
      notExists(
        db
          .select({ one: sql`1` })
          .from(members)
          .where(eq(members.userId, users.id)),
      ),
    ),
  );
}
