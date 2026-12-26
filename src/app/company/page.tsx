import type { Metadata } from "next";
import Link from "next/link";
import { listJobs } from "@/company/jobs";
import { can } from "@/company/roles";
import { requireMember } from "@/company/session";
import { StageTag } from "@/components/stage-tag";
import { getDb } from "@/db";
import { formatDate, formatPlace } from "@/lib/format";

export const metadata: Metadata = { title: "Your jobs" };

export default async function CompanyJobsPage() {
  const member = await requireMember();
  const jobs = await listJobs(getDb(), member);
  const writes = can(member.role, "edit jobs");
  return (
    <>
      <div className="title-row">
        <h1>Jobs</h1>
        {writes && (
          <Link className="button" href="/company/jobs/new">
            Write a job
          </Link>
        )}
      </div>
      {member.standing === "waiting" && (
        <p className="message">
          We check every company before its jobs are public. You can write and
          publish now. Your jobs appear as soon as we have approved{" "}
          {member.companyName}, and we will email you.
        </p>
      )}
      {jobs.length === 0 && (
        <p>
          {writes
            ? "No jobs yet. A draft can be saved with only a title."
            : "No jobs yet. A recruiter chooses which jobs you can see."}
        </p>
      )}
      <ul className="plain-list own-jobs">
        {jobs.map((job) => (
          <li key={job.id}>
            <StageTag stage={job.stage} />
            <h2>
              <Link href={`/company/jobs/${job.id}`}>{job.title}</Link>
            </h2>
            <p className="quiet">
              {job.workplace ? formatPlace(job) : "No place yet"}
              {job.closesOn &&
                `. ${job.stage === "closed" ? "Closing date was" : "Closes"} ${formatDate(job.closesOn)}`}
            </p>
            {job.newApplicants > 0 && (
              <p>
                <Link href={`/company/jobs/${job.id}/applicants`}>
                  {job.newApplicants === 1
                    ? "1 new applicant"
                    : `${job.newApplicants} new applicants`}
                </Link>
              </p>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
