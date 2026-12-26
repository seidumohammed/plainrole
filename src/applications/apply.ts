/** What an applicant can do. None of it needs an account. */
import { and, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { refusedRule } from "@/company/errors";
import type { Database } from "@/db/client";
import { isOpen } from "@/db/queries";
import {
  applicationEvents,
  applications,
  companies,
  files,
  jobs,
  type Step,
} from "@/db/schema";
import {
  alreadyAppliedMessage,
  applicationReceivedMessage,
  confirmApplicationMessage,
} from "@/email/messages";
import { addEmail } from "@/email/outbox";
import type { CheckedFile } from "./check-file";
import type { ApplicationValues } from "./form";
import { attachFile, dropFile, HOURS_TO_CONFIRM, keepFile } from "./files";
import { applicationLink } from "./links";
import { MINUTES_BEFORE_SHOWN } from "./steps";
import type { Store } from "./store";

const inTime = sql`${applications.createdAt} >
  now() - make_interval(hours => ${HOURS_TO_CONFIRM})`;

export type Applied = "sent" | "closed" | "questions changed" | "too many";

const sameList = (a: string[], b: string[]) =>
  a.length === b.length && a.every((item, n) => item === b[n]);

/**
 * Saves an application and emails its link. Applying twice gives the same
 * answer and does the same work, so this never tells who has applied. Only
 * the email differs, and only the owner of the address can read that.
 */
export async function apply(
  db: Database,
  store: Store,
  slug: string,
  { name, email, phone, answers }: ApplicationValues,
  file: CheckedFile,
): Promise<Applied> {
  const fileId = await keepFile(db, store, file);
  const result = await db.transaction(async (tx): Promise<Applied> => {
    // Asked again here, because a stored page can be older than the job. The
    // lock makes somebody who is closing the job wait for this to finish.
    const [job] = await tx
      .select({
        id: jobs.id,
        companyId: companies.id,
        title: jobs.title,
        questions: jobs.questions,
        company: companies.name,
      })
      .from(jobs)
      .innerJoin(companies, eq(companies.id, jobs.companyId))
      .where(and(eq(jobs.slug, slug), isOpen))
      .for("share", { of: jobs });
    if (!job) return "closed";
    const asked = answers.map(({ question }) => question);
    if (!sameList(asked, job.questions)) return "questions changed";

    const [earlier] = await tx
      .select({ id: applications.id })
      .from(applications)
      .where(
        and(
          eq(applications.jobId, job.id),
          eq(applications.email, email),
          isNotNull(applications.confirmedAt),
        ),
      );
    const id = earlier?.id ?? crypto.randomUUID();
    const link = applicationLink(id);
    const added = earlier
      ? await addEmail(
          tx,
          "already_applied",
          email,
          alreadyAppliedMessage(job.title, job.company, link),
        )
      : await addEmail(
          tx,
          "confirm_application",
          email,
          confirmApplicationMessage(job.title, job.company, link),
        );
    if (!added) return "too many";
    if (!earlier) {
      await tx.insert(applications).values({
        id,
        companyId: job.companyId,
        jobId: job.id,
        jobTitle: job.title,
        name,
        email,
        phone,
        answers,
      });
      await attachFile(tx, fileId, id, "uploaded");
    }
    return "sent";
  });
  // Does nothing if the application has taken the file.
  await dropFile(db, fileId);
  return result;
}

/**
 * The step as it was half an hour ago. A recruiter who presses the wrong
 * button has that long to put it right before the applicant sees it.
 */
const stepShown = sql<Step>`coalesce((
  select ${applicationEvents.toStep} from ${applicationEvents}
  where ${applicationEvents.applicationId} = ${applications.id}
    and ${applicationEvents.kind} = 'moved'
    and ${applicationEvents.createdAt} <=
      now() - make_interval(mins => ${MINUTES_BEFORE_SHOWN})
  order by ${applicationEvents.createdAt} desc limit 1), 'new')`;

/** What the private page shows. Null when there is nothing to show. */
export async function getApplication(db: Database, id: string) {
  const [found] = await db
    .select({
      jobTitle: applications.jobTitle,
      email: applications.email,
      confirmedAt: applications.confirmedAt,
      step: stepShown,
      inTime: sql<boolean>`${inTime}`,
      company: companies.name,
      companyBlocked: sql<boolean>`${companies.standing} = 'blocked'`,
      jobSlug: jobs.slug,
      hiringSteps: jobs.hiringSteps,
      fileName: files.name,
      fileStatus: files.status,
    })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .innerJoin(companies, eq(companies.id, applications.companyId))
    .leftJoin(files, eq(files.applicationId, applications.id))
    .where(eq(applications.id, id));
  return found && (found.confirmedAt || found.inTime) ? found : null;
}

export type Confirmed = "confirmed" | "missing" | "already applied";

/**
 * Makes an application count. It still works after the job has closed, because
 * the person applied in time.
 */
export async function confirmApplication(
  db: Database,
  id: string,
): Promise<Confirmed> {
  try {
    return await db.transaction(async (tx) => {
      const [changed] = await tx
        .update(applications)
        .set({ confirmedAt: sql`now()` })
        .where(
          and(
            eq(applications.id, id),
            isNull(applications.confirmedAt),
            inTime,
          ),
        )
        .returning();
      if (!changed) {
        const done = await tx.$count(
          applications,
          and(eq(applications.id, id), isNotNull(applications.confirmedAt)),
        );
        return done ? "confirmed" : "missing";
      }
      // The scan costs money, so it waits until the applicant is real.
      await tx
        .update(files)
        .set({ status: "checking", attempts: 0, nextTryAt: sql`now()` })
        .where(eq(files.applicationId, id));
      await tx
        .delete(applications)
        .where(
          and(
            eq(applications.jobId, changed.jobId),
            eq(applications.email, changed.email),
            ne(applications.id, id),
            isNull(applications.confirmedAt),
          ),
        );
      const [company] = await tx
        .select({ name: companies.name })
        .from(companies)
        .where(eq(companies.id, changed.companyId));
      await addEmail(
        tx,
        "application_received",
        changed.email,
        applicationReceivedMessage(
          changed.jobTitle,
          company!.name,
          applicationLink(id),
        ),
      );
      return "confirmed";
    });
  } catch (error) {
    // The database allows one confirmed application for each job and address.
    if (refusedRule(error) === "applications_once") return "already applied";
    throw error;
  }
}

/** Takes a new CV when the first one was refused. False when none is needed. */
export async function replaceCv(
  db: Database,
  store: Store,
  id: string,
  file: CheckedFile,
): Promise<boolean> {
  const fileId = await keepFile(db, store, file);
  const taken = await db.transaction(async (tx) => {
    const [needed] = await tx
      .select({ id: applications.id })
      .from(applications)
      .where(and(eq(applications.id, id), isNotNull(applications.confirmedAt)))
      .for("update");
    if (!needed) return false;
    if (await tx.$count(files, eq(files.applicationId, id))) return false;
    await attachFile(tx, fileId, id, "checking");
    return true;
  });
  await dropFile(db, fileId);
  return taken;
}
