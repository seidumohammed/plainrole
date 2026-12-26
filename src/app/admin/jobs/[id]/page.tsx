import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getJob } from "@/admin/moderate";
import { requireAdmin } from "@/admin/session";
import { standingLabel } from "@/admin/words";
import { JobDecisionForm } from "@/components/admin-forms";
import { AdminLog } from "@/components/admin-log";
import { JobArticle } from "@/components/job-article";
import { OutsideJob } from "@/components/outside-job";
import { getDb } from "@/db";
import { formatMoment } from "@/lib/format";
import { reasonLabel } from "@/reports/reasons";

export const metadata: Metadata = { title: "Check a job" };

export default async function AdminJobPage({
  params,
  searchParams,
}: PageProps<"/admin/jobs/[id]">) {
  await requireAdmin();
  const found = await getJob(getDb(), (await params).id);
  if (!found) notFound();
  const { job, company, reports, history } = found;
  return (
    <>
      {(await searchParams).done === "yes" && (
        <p className="message" role="status">
          Saved.
        </p>
      )}
      <h1>Check a job</h1>
      <p className="job-company">
        {job.title}. {job.hiddenAt ? "Hidden from visitors" : "Not hidden"}
        {company && (
          <>
            .{" "}
            <Link href={`/admin/companies/${company.id}`}>{company.name}</Link>:{" "}
            {standingLabel[company.standing].toLowerCase()}
          </>
        )}
        .
      </p>
      {reports.length > 0 && (
        <>
          <h2>Reports</h2>
          <ul className="plain-list history">
            {reports.map((report) => (
              <li key={report.id}>
                <p>
                  <strong>{reasonLabel[report.reason]}</strong>
                </p>
                {report.details && <p className="note">{report.details}</p>}
                <p className="quiet">
                  {formatMoment(report.createdAt)}
                  {report.handledAt && ". Dealt with"}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
      <h2>Decide</h2>
      <JobDecisionForm
        key={history.length}
        id={job.id}
        hidden={!!job.hiddenAt}
        reported={reports.some(({ handledAt }) => !handledAt)}
      />
      <h2>History</h2>
      <AdminLog events={history} />
      <h2>The job as visitors see it</h2>
      <div className="preview">
        {company ? (
          <JobArticle job={job} company={company} title="h3" />
        ) : (
          <OutsideJob job={job} title="h3" />
        )}
      </div>
    </>
  );
}
