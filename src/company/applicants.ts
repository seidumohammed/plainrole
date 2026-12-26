/**
 * What a company does with the people who applied. Each function takes the
 * signed-in member first, and gets the company from there. Somebody else's
 * applicant and one who does not exist give the same empty answer.
 */
import { and, asc, count, desc, eq, exists, inArray, sql } from "drizzle-orm";
import { applicationLink } from "@/applications/links";
import { stepShown } from "@/applications/shown";
import type { Store } from "@/applications/store";
import type { Database } from "@/db/client";
import {
  applicationEvents,
  applications,
  emails,
  files,
  jobs,
  type Step,
} from "@/db/schema";
import { movedMessage } from "@/email/messages";
import { addEmail, cancelEmails, inHalfAnHour } from "@/email/outbox";
import {
  bringTimeBack,
  emailColumns,
  endTime,
  getTime,
  TooManyEmails,
} from "./appointments";
import { isId } from "./errors";
import { within } from "./reach";
import { insist, type Member } from "./roles";

export const PAGE_SIZE = 50;

/** How many people are at each step of one job. */
export async function countSteps(db: Database, member: Member, jobId: string) {
  const counts: Partial<Record<Step, number>> = {};
  if (!isId(jobId)) return counts;
  const rows = await db
    .select({ step: applications.step, total: count() })
    .from(applications)
    .where(and(eq(applications.jobId, jobId), within(db, member)))
    .groupBy(applications.step);
  for (const { step, total } of rows) counts[step] = total;
  return counts;
}

/** People at one step, the longest waiting first. */
export async function listApplicants(
  db: Database,
  member: Member,
  jobId: string,
  step: Step,
  page = 1,
) {
  if (!isId(jobId)) return [];
  return db
    .select({
      id: applications.id,
      name: applications.name,
      confirmedAt: applications.confirmedAt,
    })
    .from(applications)
    .where(
      and(
        eq(applications.jobId, jobId),
        eq(applications.step, step),
        within(db, member),
      ),
    )
    .orderBy(asc(applications.confirmedAt), asc(applications.id))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);
}

export async function getApplicant(db: Database, member: Member, id: string) {
  if (!isId(id)) return null;
  const [found] = await db
    .select({
      id: applications.id,
      jobId: applications.jobId,
      jobTitle: applications.jobTitle,
      name: applications.name,
      email: applications.email,
      phone: applications.phone,
      answers: applications.answers,
      step: applications.step,
      // What the applicant has been told, which can be an earlier step.
      stepKnown: stepShown,
      jobTimeZone: jobs.timeZone,
      confirmedAt: applications.confirmedAt,
      fileName: files.name,
      fileStatus: files.status,
    })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .leftJoin(files, eq(files.applicationId, applications.id))
    .where(and(eq(applications.id, id), within(db, member)));
  if (!found) return null;
  const [events, time] = await Promise.all([
    db
      .select({ event: applicationEvents, email: emailColumns })
      .from(applicationEvents)
      .leftJoin(emails, eq(emails.eventId, applicationEvents.id))
      .where(eq(applicationEvents.applicationId, id))
      .orderBy(desc(applicationEvents.createdAt), desc(applicationEvents.id)),
    getTime(db, id),
  ]);
  const history = events.map(({ event, email }) => ({ ...event, email }));
  return { ...found, history, time };
}

export type Moved = { result: "moved" | "missing" | "changed" | "too many" };

/**
 * Moves somebody to another step. `from` is the step the person deciding saw.
 * If a colleague moved the applicant in between, nothing is changed.
 *
 * `words` is the email to the applicant, or null for none. It waits half an
 * hour. Moving the person again before then stops it.
 */
export async function moveApplicant(
  db: Database,
  member: Member,
  id: string,
  from: Step,
  to: Step,
  words: string | null = null,
): Promise<Moved> {
  insist(member, "move applicants");
  if (!isId(id)) return { result: "missing" };
  const theirs = and(eq(applications.id, id), within(db, member));
  const move = db.transaction(async (tx): Promise<Moved> => {
    // Locked, so two people who decide at once take turns.
    const [now] = await tx
      .select({
        id: applications.id,
        step: applications.step,
        email: applications.email,
        jobTitle: applications.jobTitle,
      })
      .from(applications)
      .where(theirs)
      .for("update");
    if (!now) return { result: "missing" };
    // Pressing the button twice is harmless.
    if (now.step === to) return { result: "moved" };
    if (now.step !== from) return { result: "changed" };
    await tx.update(applications).set({ step: to }).where(theirs);
    await cancelEmails(tx, ofMoves(tx, id));
    const [event] = await tx
      .insert(applicationEvents)
      .values({
        applicationId: id,
        kind: "moved",
        userId: member.userId,
        userName: member.name,
        fromStep: from,
        toStep: to,
        // The time of the move itself, not of the wait for the lock.
        createdAt: sql`clock_timestamp()`,
      })
      .returning({ id: applicationEvents.id });
    await endTime(tx, member, now, true);
    await bringTimeBack(tx, member, now, to);
    if (words !== null && to !== "new") {
      const added = await addEmail(
        tx,
        "moved",
        now.email,
        movedMessage(
          now.jobTitle,
          member.companyName,
          words,
          applicationLink(id),
          member.email,
        ),
        { eventId: event!.id, dueAt: inHalfAnHour },
      );
      if (!added) throw new TooManyEmails();
    }
    return { result: "moved" };
  });
  return move.catch((error) => {
    if (error instanceof TooManyEmails) return { result: "too many" };
    throw error;
  });
}

const ofMoves = (db: Pick<Database, "select">, applicationId: string) =>
  inArray(
    emails.eventId,
    db
      .select({ id: applicationEvents.id })
      .from(applicationEvents)
      .where(eq(applicationEvents.applicationId, applicationId)),
  );

/** Stops the email of a move, and leaves the move as it is. */
export async function stopMoveEmail(db: Database, member: Member, id: string) {
  insist(member, "move applicants");
  if (!isId(id)) return;
  await db.transaction(async (tx) => {
    const [found] = await tx
      .select({ id: applications.id })
      .from(applications)
      .where(and(eq(applications.id, id), within(tx, member)))
      .for("update");
    if (found) await cancelEmails(tx, ofMoves(tx, id));
  });
}

/** False when the member can no longer reach the applicant. */
export async function addNote(
  db: Database,
  member: Member,
  id: string,
  note: string,
): Promise<boolean> {
  if (!isId(id)) return false;
  return db.transaction(async (tx) => {
    const [found] = await tx
      .select({ id: applications.id })
      .from(applications)
      .where(and(eq(applications.id, id), within(tx, member)))
      .for("share");
    if (!found) return false;
    await tx.insert(applicationEvents).values({
      applicationId: id,
      kind: "note",
      userId: member.userId,
      userName: member.name,
      note,
    });
    return true;
  });
}

/** Only the writer can remove a note. Moves and openings always stay. */
export async function removeNote(db: Database, member: Member, noteId: string) {
  if (!isId(noteId)) return false;
  const gone = await db
    .delete(applicationEvents)
    .where(
      and(
        eq(applicationEvents.id, noteId),
        eq(applicationEvents.kind, "note"),
        eq(applicationEvents.userId, member.userId),
        exists(
          db
            .select({ one: sql`1` })
            .from(applications)
            .where(
              and(
                eq(applications.id, applicationEvents.applicationId),
                within(db, member),
              ),
            ),
        ),
      ),
    )
    .returning({ id: applicationEvents.id });
  return gone.length > 0;
}

export type OpenedCv =
  | { name: string; type: string; bytes: Buffer }
  | "missing" // Not theirs, or not checked for viruses yet. Never say which.
  | "unavailable"; // Storage has a problem. Worth trying again.

/**
 * Hands over a CV and records who opened it. Access is checked again after
 * the file has arrived from storage, in the same change that writes the
 * record. So nobody gets a file without a record, or after losing access.
 */
export async function openCv(
  db: Database,
  store: Store,
  member: Member,
  id: string,
): Promise<OpenedCv> {
  if (!isId(id)) return "missing";
  const find = (from: Pick<Database, "select">) =>
    from
      .select({ id: files.id, name: files.name, type: files.type })
      .from(applications)
      .innerJoin(files, eq(files.applicationId, applications.id))
      .where(
        and(
          eq(applications.id, id),
          eq(files.status, "clean"),
          within(from, member),
        ),
      );
  const [file] = await find(db);
  if (!file) return "missing";
  const bytes = await store.get(file.id).catch((error: Error) => {
    // Storage is never told who a file belongs to, so this is safe to log.
    console.error(`File ${file.id}: ${error.message.split("\n")[0]}`);
    return null;
  });
  if (!bytes) return "unavailable";
  return db.transaction(async (tx) => {
    const [still] = await find(tx).for("share");
    if (still?.id !== file.id) return "missing";
    await tx.insert(applicationEvents).values({
      applicationId: id,
      kind: "opened_cv",
      userId: member.userId,
      userName: member.name,
    });
    return { name: file.name, type: file.type, bytes };
  });
}
