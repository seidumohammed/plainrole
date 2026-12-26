import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  chooseManagersAction,
  closeJobAction,
  copyJobAction,
  deleteDraftAction,
} from "@/app/company/actions";
import { countSteps } from "@/company/applicants";
import { getJob, listManagers } from "@/company/jobs";
import { can } from "@/company/roles";
import { requireMember } from "@/company/session";
import { JobArticle } from "@/components/job-article";
import { StageTag } from "@/components/stage-tag";
import { getDb } from "@/db";

export const metadata: Metadata = { title: "Job" };

const done: Record<string, string> = {
  draft: "Draft saved. Only your team can see it.",
  public: "Saved. The public page is up to date.",
  closed: "This job is closed.",
  managers: "Hiring managers saved.",
};

export default async function OwnJobPage({
  params,
  searchParams,
}: PageProps<"/company/jobs/[id]">) {
  const member = await requireMember();
  const found = await getJob(getDb(), member, (await params).id);
  if (!found) notFound();
  const { job, stage, company } = found;
  const writes = can(member.role, "edit jobs");
  const managers = writes ? await listManagers(getDb(), member, job.id) : [];
  const steps = await countSteps(getDb(), member, job.id);
  const people = Object.values(steps).reduce((sum, n) => sum + n, 0);
  const asked = String((await searchParams).done);
  const isPublic = company.standing === "approved" && !job.hiddenAt;
  const message = asked === "public" && !isPublic ? "Saved." : done[asked];
  return (
    <>
      {message && (
        <p className="message" role="status">
          {message}
        </p>
      )}
      {stage === "open" && !isPublic && (
        <p className="message">
          {job.hiddenAt
            ? "An administrator of Plainrole has hidden this job. Visitors cannot see it."
            : `Not public yet. Visitors see this job as soon as we have approved ${company.name}.`}
        </p>
      )}
      <div className="job-tools">
        <StageTag stage={stage} />
        {stage !== "draft" && isPublic && (
          <Link href={`/jobs/${job.slug}`}>See the public page</Link>
        )}
        {stage !== "draft" && (
          <Link href={`/company/jobs/${job.id}/applicants`}>
            {people === 1 ? "1 applicant" : `${people} applicants`}
          </Link>
        )}
        {writes && stage !== "closed" && (
          <Link className="button" href={`/company/jobs/${job.id}/edit`}>
            {stage === "draft" ? "Edit or publish" : "Edit"}
          </Link>
        )}
        {writes && (
          <form action={copyJobAction.bind(null, job.id)}>
            <button className="button second">Copy as a new draft</button>
          </form>
        )}
        {writes && stage === "open" && (
          <details>
            <summary>Close this job</summary>
            <form action={closeJobAction.bind(null, job.id)}>
              <p>
                People can no longer apply. This cannot be undone, but you can
                copy the job later.
              </p>
              <button className="button danger">Close it now</button>
            </form>
          </details>
        )}
        {writes && stage === "draft" && (
          <details>
            <summary>Delete this draft</summary>
            <form action={deleteDraftAction.bind(null, job.id)}>
              <p>The draft is removed for good.</p>
              <button className="button danger">Delete it now</button>
            </form>
          </details>
        )}
      </div>

      {managers.length > 0 && (
        <form
          className="managers"
          action={chooseManagersAction.bind(null, job.id)}
        >
          <fieldset>
            <legend>Hiring managers who can see this job</legend>
            {managers.map((manager) => (
              <label className="choice" key={manager.userId}>
                <input
                  type="checkbox"
                  name="manager"
                  value={manager.userId}
                  defaultChecked={manager.chosen}
                />
                {manager.name}
              </label>
            ))}
          </fieldset>
          <button className="button second">Save hiring managers</button>
        </form>
      )}

      <p className="quiet preview-note">
        {stage === "draft"
          ? "This is how visitors will see it:"
          : "This is how visitors see it:"}
      </p>
      <div className="preview">
        <JobArticle job={job} company={company} />
      </div>
    </>
  );
}
