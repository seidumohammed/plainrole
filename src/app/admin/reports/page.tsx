import type { Metadata } from "next";
import Link from "next/link";
import { listReported } from "@/admin/moderate";
import { requireAdmin } from "@/admin/session";
import { getDb } from "@/db";
import type { ReportReason } from "@/db/schema";
import { formatMoment } from "@/lib/format";
import { reasonLabel } from "@/reports/reasons";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage() {
  await requireAdmin();
  const jobs = await listReported(getDb());
  return (
    <>
      <h1>Reports</h1>
      {jobs.length === 0 && <p>No reports are waiting.</p>}
      <ul className="plain-list history">
        {jobs.map((job) => (
          <li key={job.jobId}>
            <p>
              <Link href={`/admin/jobs/${job.jobId}`}>{job.title}</Link>,{" "}
              {job.employer}
            </p>
            <p>
              {job.reasons
                .map((reason) => reasonLabel[reason as ReportReason])
                .join(". ")}
              .
            </p>
            <p className="quiet">
              {job.total === 1 ? "1 report" : `${job.total} reports`}, the first
              on {formatMoment(job.first)}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
