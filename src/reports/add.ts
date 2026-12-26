import { and, eq, isNull } from "drizzle-orm";
import type { Database } from "@/db/client";
import { getPublishedJob } from "@/db/queries";
import { reports, type ReportReason } from "@/db/schema";

/** After this many, more of the same tell an administrator nothing new. */
const MOST_WAITING = 50;

/** False when there is no such job for the public to see. */
export async function addReport(
  db: Database,
  slug: string,
  reason: ReportReason,
  details: string,
): Promise<boolean> {
  const found = await getPublishedJob(db, slug);
  if (!found) return false;
  const { job, company } = found;
  const waiting = await db.$count(
    reports,
    and(eq(reports.jobId, job.id), isNull(reports.handledAt)),
  );
  if (waiting < MOST_WAITING)
    await db.insert(reports).values({
      jobId: job.id,
      jobTitle: job.title,
      employer: job.employer ?? company!.name,
      reason,
      details,
    });
  return true;
}
