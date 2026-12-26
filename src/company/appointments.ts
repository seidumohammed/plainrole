/**
 * Times for calls and interviews. The applicant hears of a new time, a change
 * or a cancellation half an hour later, and only if it still stands.
 */
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { applicationLink } from "@/applications/links";
import { timeTold } from "@/applications/shown";
import type { Database } from "@/db/client";
import {
  applicationEvents,
  applications,
  appointments,
  emails,
  type Step,
} from "@/db/schema";
import {
  reminderMessage,
  timeOffMessage,
  timeSetMessage,
} from "@/email/messages";
import { addEmail, inHalfAnHour } from "@/email/outbox";
import { isId } from "./errors";
import { within } from "./reach";
import { insist, type Member } from "./roles";

export type NewTime = {
  day: string;
  time: string;
  timeZone: string;
  place: string;
};

/** Thrown inside a change, so nothing of it is kept. */
export class TooManyEmails extends Error {}

type Work = Pick<
  Database,
  "select" | "insert" | "update" | "delete" | "execute"
>;
type Person = { id: string; email: string; jobTitle: string };

const live = (applicationId: string) =>
  and(
    eq(appointments.applicationId, applicationId),
    isNull(appointments.endedAt),
  );

const now = sql`clock_timestamp()`;

async function must(added: Promise<string | null>) {
  if (!(await added)) throw new TooManyEmails();
}

async function announce(
  tx: Work,
  member: Member,
  person: Person,
  made: typeof appointments.$inferSelect,
) {
  const told = await timeTold(tx, person.id, made.step);
  const link = applicationLink(person.id);
  const { companyName: company, email: replyTo } = member;
  await must(
    addEmail(
      tx,
      "appointment_set",
      person.email,
      timeSetMessage(person.jobTitle, company, made, !!told, link, replyTo),
      { appointmentId: made.id, dueAt: inHalfAnHour },
    ),
  );
  // One that is sooner than this has only just been announced.
  if (made.startsAt.getTime() - Date.now() > 36 * 3_600_000)
    await must(
      addEmail(
        tx,
        "appointment_reminder",
        person.email,
        reminderMessage(person.jobTitle, company, made, link, replyTo),
        {
          appointmentId: made.id,
          dueAt: sql`${made.startsAt}::timestamptz - interval '24 hours'`,
        },
      ),
    );
}

/** Ends the time that stands, and tells an applicant who knew of one. */
export async function endTime(
  tx: Work,
  member: Member,
  person: Person,
  byMove: boolean,
): Promise<boolean> {
  const [ended] = await tx
    .update(appointments)
    .set({ endedAt: now, endedByMove: byMove })
    .where(live(person.id))
    .returning();
  if (!ended) return false;
  const told = await timeTold(tx, person.id, ended.step);
  if (told && told.startsAt > new Date())
    await must(
      addEmail(
        tx,
        "appointment_off",
        person.email,
        timeOffMessage(
          person.jobTitle,
          member.companyName,
          told,
          applicationLink(person.id),
          member.email,
        ),
        { appointmentId: ended.id, dueAt: inHalfAnHour },
      ),
    );
  return true;
}

/**
 * Moving somebody back within half an hour also brings back the time that the
 * move ended, as if nothing had happened.
 */
export async function bringTimeBack(
  tx: Work,
  member: Member,
  person: Person,
  step: Step,
) {
  const [last] = await tx
    .select({
      row: appointments,
      recent: sql<boolean>`${appointments.endedAt} > now()
        - make_interval(mins => 30) and ${appointments.startsAt} > now()`,
      announced: sql<boolean>`${appointments.endedAt}
        - ${appointments.createdAt} >= make_interval(mins => 30)`,
    })
    .from(appointments)
    .where(eq(appointments.applicationId, person.id))
    .orderBy(desc(appointments.createdAt), desc(appointments.id))
    .limit(1);
  if (!last?.recent || !last.row.endedByMove || last.row.step !== step) return;
  if (last.announced) {
    await tx
      .update(appointments)
      .set({ endedAt: null, endedByMove: false })
      .where(eq(appointments.id, last.row.id));
    await tx
      .delete(emails)
      .where(
        and(
          eq(emails.appointmentId, last.row.id),
          eq(emails.kind, "appointment_off"),
          eq(emails.status, "waiting"),
        ),
      );
    return;
  }
  // The applicant has not heard of it yet, so it starts its half hour again.
  const { id: _, createdAt, endedAt, endedByMove, ...same } = last.row;
  const [made] = await tx.insert(appointments).values(same).returning();
  await announce(tx, member, person, made!);
}

const findPerson = (tx: Pick<Database, "select">, member: Member, id: string) =>
  tx
    .select({
      id: applications.id,
      email: applications.email,
      jobTitle: applications.jobTitle,
      step: applications.step,
    })
    .from(applications)
    .where(and(eq(applications.id, id), within(tx, member)))
    .for("update");

/** `seen` is the time that stood when the page was opened, if there was one. */
const unchanged = async (tx: Work, id: string, seen: string | null) => {
  const [standing] = await tx.select().from(appointments).where(live(id));
  return { standing, same: (standing?.id ?? null) === seen };
};

export type TimeSet =
  | "set"
  | "missing"
  | "changed"
  | "wrong step"
  | "too soon"
  | "too far"
  | "too many";

export async function setTime(
  db: Database,
  member: Member,
  id: string,
  seen: string | null,
  { day, time, timeZone, place }: NewTime,
): Promise<TimeSet> {
  insist(member, "move applicants");
  if (!isId(id)) return "missing";
  try {
    return await db.transaction(async (tx): Promise<TimeSet> => {
      const [person] = await findPerson(tx, member, id);
      if (!person) return "missing";
      const { step } = person;
      if (step !== "call" && step !== "interview") return "wrong step";
      const { rows } = await tx.execute<{
        at: string;
        soon: boolean;
        far: boolean;
      }>(sql`
        select at::text, at < now() + interval '1 hour' as soon,
          at > now() + interval '1 year' as far
        from (select (${day}::date + ${time}::time)
          at time zone ${timeZone} as at) as chosen`);
      const { at, soon, far } = rows[0]!;
      if (soon) return "too soon";
      if (far) return "too far";
      const startsAt = new Date(at);
      const { standing, same } = await unchanged(tx, id, seen);
      // Pressing the button twice is harmless.
      if (
        standing &&
        standing.startsAt.getTime() === startsAt.getTime() &&
        standing.timeZone === timeZone &&
        standing.place === place
      )
        return "set";
      if (!same) return "changed";
      if (standing)
        await tx.update(appointments).set({ endedAt: now }).where(live(id));
      const [made] = await tx
        .insert(appointments)
        .values({
          applicationId: id,
          step,
          startsAt,
          timeZone,
          place,
          createdAt: now,
        })
        .returning();
      await announce(tx, member, person, made!);
      await record(tx, member, id, "set_time");
      return "set";
    });
  } catch (error) {
    if (error instanceof TooManyEmails) return "too many";
    throw error;
  }
}

export async function cancelTime(
  db: Database,
  member: Member,
  id: string,
  seen: string,
): Promise<"cancelled" | "missing" | "changed" | "too many"> {
  insist(member, "move applicants");
  if (!isId(id)) return "missing";
  try {
    return await db.transaction(async (tx) => {
      const [person] = await findPerson(tx, member, id);
      if (!person) return "missing";
      const { standing, same } = await unchanged(tx, id, seen);
      if (!standing) return "cancelled";
      if (!same) return "changed";
      await endTime(tx, member, person, false);
      await record(tx, member, id, "cancelled_time");
      return "cancelled";
    });
  } catch (error) {
    if (error instanceof TooManyEmails) return "too many";
    throw error;
  }
}

const record = (
  tx: Work,
  member: Member,
  applicationId: string,
  kind: "set_time" | "cancelled_time",
) =>
  tx.insert(applicationEvents).values({
    applicationId,
    kind,
    userId: member.userId,
    userName: member.name,
    createdAt: now,
  });

/** The time that stands, with what became of its first email. */
export async function getTime(db: Database, applicationId: string) {
  const [found] = await db
    .select({
      id: appointments.id,
      step: appointments.step,
      startsAt: appointments.startsAt,
      timeZone: appointments.timeZone,
      place: appointments.place,
      // As the applicant's clock and calendar would show it, to fill the form.
      day: sql<string>`to_char(${appointments.startsAt}
        at time zone ${appointments.timeZone}, 'YYYY-MM-DD')`,
      time: sql<string>`to_char(${appointments.startsAt}
        at time zone ${appointments.timeZone}, 'HH24:MI')`,
      email: emailColumns,
    })
    .from(appointments)
    .leftJoin(
      emails,
      and(
        eq(emails.appointmentId, appointments.id),
        eq(emails.kind, "appointment_set"),
      ),
    )
    .where(live(applicationId))
    .orderBy(asc(appointments.createdAt));
  return found ?? null;
}

/** What a recruiter may know of an email. Never its text or its problem. */
export const emailColumns = {
  status: emails.status,
  dueAt: emails.nextTryAt,
  attempts: emails.attempts,
};
