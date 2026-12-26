/**
 * The list of waiting emails. An email is saved in the same database change as
 * the event that caused it, and sent afterwards. So a failed change sends
 * nothing, and a crash loses nothing.
 */
import {
  and,
  asc,
  count,
  eq,
  gt,
  inArray,
  isNull,
  lt,
  ne,
  notExists,
  sql,
  type SQL,
} from "drizzle-orm";
import { MINUTES_BEFORE_SHOWN } from "@/applications/steps";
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
 * working is no use. It counts from the moment the email is due. Nothing goes
 * past 20 hours, because the provider's protection against repeats lasts 24.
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
  moved: 20,
  appointment_set: 20,
  appointment_off: 20,
  appointment_reminder: 20,
  confirm_alert: 12,
  alert: 20,
};

/** So nobody can fill a stranger's inbox. Their earlier emails still work. */
const MOST_IN_AN_HOUR = 5;
/** Somebody looking for work may apply for many jobs, or have many alerts. */
const MOST_FOR_APPLICANTS = 15;
const forApplicants: EmailKind[] = [
  "confirm_application",
  "already_applied",
  "application_received",
  "cv_refused",
  "moved",
  "appointment_set",
  "appointment_off",
  "appointment_reminder",
  "alert",
];

const KEEP_DAYS = 30;
const UNCONFIRMED_DAYS = 7;

/** Moves and times can be taken back for this long before anybody hears. */
export const inHalfAnHour = sql`now()
  + make_interval(mins => ${MINUTES_BEFORE_SHOWN})`;

type Links = {
  companyId?: string;
  eventId?: string;
  appointmentId?: string;
  alertId?: string;
  /** When the email should go. Now, if this is left out. */
  dueAt?: SQL;
};

/** Null when this person was sent too many of these in the last hour. */
export async function addEmail(
  work: Work,
  kind: EmailKind,
  recipient: string,
  message: Message,
  { dueAt = sql`now()`, ...links }: Links = {},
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
  const most = forApplicants.includes(kind)
    ? MOST_FOR_APPLICANTS
    : MOST_IN_AN_HOUR;
  if (recent!.total >= most) return null;
  const id = crypto.randomUUID();
  await work.insert(emails).values({
    id,
    kind,
    recipient,
    ...links,
    sealed: seal(id, JSON.stringify(message)),
    nextTryAt: dueAt,
    giveUpAt: sql`${dueAt} + make_interval(mins => ${HOURS_TO_TRY[kind] * 60})`,
  });
  return id;
}

/** Said when an email is stopped after a first try that may have worked. */
export const MAY_HAVE_GONE = "stopped after a try";

/** Stops emails that have not gone out yet. */
export async function cancelEmails(work: Work, which: SQL | undefined) {
  await work
    .update(emails)
    .set({
      status: "cancelled",
      sealed: null,
      finishedAt: sql`now()`,
      problem: sql`case when ${emails.attempts} > 0
        then ${MAY_HAVE_GONE} else null end`,
    })
    .where(and(which, eq(emails.status, "waiting")));
}

export const cancelEmail = (work: Work, id: string) =>
  cancelEmails(work, eq(emails.id, id));

/**
 * Whether the reason for an email still holds. Asked just before it goes. An
 * applicant who was moved again gets no news of the earlier step, and nobody
 * is reminded of a time that was cancelled.
 */
export async function stillTrue(db: Database, id: string): Promise<boolean> {
  const { rows } = await db.execute<{ yes: boolean }>(sql`
    select case
      when e.event_id is not null then exists (
        select 1 from application_events v
        join applications a on a.id = v.application_id
        join companies c on c.id = a.company_id
        where v.id = e.event_id and c.standing <> 'blocked'
          and v.id = (select id from application_events
            where application_id = a.id and kind = 'moved'
            order by created_at desc, id desc limit 1))
      when e.appointment_id is not null then exists (
        select 1 from appointments p
        join applications a on a.id = p.application_id
        join companies c on c.id = a.company_id
        where p.id = e.appointment_id and c.standing <> 'blocked'
          and p.starts_at > now()
          and case when e.kind = 'appointment_off'
            then not exists (select 1 from appointments other
              where other.application_id = a.id and other.ended_at is null)
            else p.ended_at is null end)
      else true end as yes
    from emails e where e.id = ${id}`);
  return rows[0]?.yes ?? false;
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
  result: "sent" | "failed" | "cancelled",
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
    .where(
      // It can be stopped while it is on its way. Then the record says "sent",
      // because that is what happened.
      result === "sent"
        ? and(
            eq(emails.id, id),
            inArray(emails.status, ["waiting", "cancelled"]),
          )
        : stillWaiting(id),
    );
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
  await db.delete(emails).where(
    and(
      ne(emails.status, "waiting"),
      // Part of an application's history, and deleted with it.
      isNull(emails.eventId),
      isNull(emails.appointmentId),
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
