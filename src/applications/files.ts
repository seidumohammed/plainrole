/** The life of a CV: kept, scanned, and deleted when nobody needs it. */
import { and, asc, eq, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { applications, companies, files } from "@/db/schema";
import { cvRefusedMessage } from "@/email/messages";
import { addEmail, type Work } from "@/email/outbox";
import { wakeWorker } from "@/email/worker";
import { LEASE_MINUTES, startWorker, waitAfter, wake } from "@/lib/worker";
import type { CheckedFile } from "./check-file";
import { applicationLink } from "./links";
import type { Scan } from "./scan";
import type { Store } from "./store";

/** Applicants have this long to confirm. Then everything they sent goes. */
export const HOURS_TO_CONFIRM = 24;

const noLongerNeeded = isNull(files.applicationId);
const hasWork = or(noLongerNeeded, eq(files.status, "checking"));

/**
 * Saves a file that belongs to nobody yet. The row comes first and is due for
 * deletion in an hour. So if the server stops at any point, the file still
 * goes away, unless an application has claimed it by then.
 */
export async function keepFile(
  db: Database,
  store: Store,
  { name, type, bytes }: CheckedFile,
): Promise<string> {
  const [file] = await db
    .insert(files)
    .values({
      name,
      type,
      size: bytes.length,
      nextTryAt: sql`now() + interval '1 hour'`,
    })
    .returning({ id: files.id });
  await store.put(file!.id, bytes, type);
  return file!.id;
}

/** Gives a saved file to an application. */
export async function attachFile(
  work: Work,
  id: string,
  applicationId: string,
  status: "uploaded" | "checking",
) {
  const attached = await work
    .update(files)
    .set({ applicationId, status, nextTryAt: sql`now()` })
    .where(and(eq(files.id, id), noLongerNeeded))
    .returning({ id: files.id });
  if (attached.length === 0) throw new Error("The file was already deleted");
}

/** For a file that was saved but is not wanted after all. */
export async function dropFile(db: Database, id: string) {
  await db
    .update(files)
    .set({ nextTryAt: sql`now()` })
    .where(and(eq(files.id, id), noLongerNeeded));
}

/** Takes the next file with work to do. See claimEmail for how this is safe. */
async function claimFile(db: Database) {
  const next = db
    .select({ id: files.id })
    .from(files)
    .where(and(hasWork, sql`${files.nextTryAt} <= now()`))
    .orderBy(asc(files.nextTryAt))
    .limit(1)
    .for("update", { skipLocked: true });
  const [file] = await db
    .update(files)
    .set({
      attempts: sql`${files.attempts} + 1`,
      nextTryAt: sql`now() + make_interval(mins => ${LEASE_MINUTES})`,
    })
    .where(eq(files.id, sql`(${next})`))
    .returning({
      id: files.id,
      applicationId: files.applicationId,
      attempts: files.attempts,
    });
  return file ?? null;
}

/** Takes a harmful file away from its application, and tells the applicant. */
async function refuse(db: Database, id: string) {
  await db.transaction(async (tx) => {
    const [found] = await tx
      .select({
        applicationId: applications.id,
        email: applications.email,
        jobTitle: applications.jobTitle,
        company: companies.name,
      })
      .from(files)
      .innerJoin(applications, eq(applications.id, files.applicationId))
      .innerJoin(companies, eq(companies.id, applications.companyId))
      .where(and(eq(files.id, id), eq(files.status, "checking")))
      .for("update", { of: files });
    // Already refused by another try, or the application is gone.
    if (!found) return;
    await tx
      .update(files)
      .set({ applicationId: null, attempts: 0, nextTryAt: sql`now()` })
      .where(eq(files.id, id));
    await addEmail(
      tx,
      "cv_refused",
      found.email,
      cvRefusedMessage(
        found.jobTitle,
        found.company,
        applicationLink(found.applicationId),
      ),
    );
  });
  wakeWorker();
}

/** Scans or deletes one file. False when there is nothing to do. */
export async function doNextFile(
  db: Database,
  store: Store,
  scan: Scan | null,
): Promise<boolean> {
  const file = await claimFile(db);
  if (!file) return false;
  const { id, attempts } = file;
  try {
    if (!file.applicationId) {
      // Storage first. The row is what remembers that the file exists.
      await store.remove(id);
      await db.delete(files).where(and(eq(files.id, id), noLongerNeeded));
      return true;
    }
    if (!scan) throw new Error("No virus scanner is set up");
    const bytes = await store.get(id);
    if (!bytes) console.error(`File ${id} is missing from storage`);
    if (bytes && (await scan(bytes)) === "clean")
      await db
        .update(files)
        .set({ status: "clean" })
        .where(
          and(
            eq(files.id, id),
            eq(files.status, "checking"),
            isNotNull(files.applicationId),
          ),
        );
    else await refuse(db, id);
  } catch (error) {
    // Neither storage nor the scanner is told who the file belongs to, so
    // their messages are safe to log.
    const { message } = error as Error;
    console.error(`File ${id}, try ${attempts}: ${message.split("\n")[0]}`);
    await db
      .update(files)
      .set({
        nextTryAt: sql`now() + make_interval(secs => ${waitAfter(attempts)})`,
      })
      .where(and(eq(files.id, id), eq(files.attempts, attempts)));
  }
  return true;
}

export async function nextFileDue(db: Database): Promise<number | null> {
  const [row] = await db
    .select({
      wait: sql<
        number | null
      >`(extract(epoch from min(${files.nextTryAt}) - now()) * 1000)::float8`,
    })
    .from(files)
    .where(hasWork);
  return row!.wait === null ? null : Math.max(0, Math.ceil(row!.wait));
}

/** Deletes applications nobody confirmed. Their files follow by themselves. */
export async function deleteUnconfirmed(db: Database) {
  await db
    .delete(applications)
    .where(
      and(
        isNull(applications.confirmedAt),
        lt(
          applications.createdAt,
          sql`now() - make_interval(hours => ${HOURS_TO_CONFIRM})`,
        ),
      ),
    );
}

export const startFileWorker = (
  db: Database,
  store: Store,
  scan: Scan | null,
) =>
  startWorker("file", {
    doNext: () => doNextFile(db, store, scan),
    nextDue: () => nextFileDue(db),
    cleanUp: () => deleteUnconfirmed(db),
    cleanEvery: 3_600_000,
  });

export const wakeFileWorker = () => wake("file");
