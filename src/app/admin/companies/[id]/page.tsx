import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCompany } from "@/admin/moderate";
import { requireAdmin } from "@/admin/session";
import { isFreeEmail, standingLabel } from "@/admin/words";
import { CompanyDecisionForm } from "@/components/admin-forms";
import { AdminLog } from "@/components/admin-log";
import { getDb } from "@/db";
import { countryName } from "@/lib/format";

export const metadata: Metadata = { title: "Check a company" };

export default async function AdminCompanyPage({
  params,
  searchParams,
}: PageProps<"/admin/companies/[id]">) {
  await requireAdmin();
  const found = await getCompany(getDb(), (await params).id);
  if (!found) notFound();
  const { company, owners, jobs, history } = found;
  const { standing } = company;
  return (
    <>
      {(await searchParams).done === "yes" && (
        <p className="message" role="status">
          Saved. The owner gets an email.
        </p>
      )}
      <h1>{company.name}</h1>
      <p className="job-company">{standingLabel[standing]}</p>
      <dl className="details across">
        <div>
          <dt>Website</dt>
          <dd>
            {company.website ? (
              <a href={company.website} rel="noreferrer nofollow">
                {company.website}
              </a>
            ) : (
              "Not given"
            )}
          </dd>
        </div>
        <div>
          <dt>Main office</dt>
          <dd>
            {company.city}, {countryName(company.country)}
          </dd>
        </div>
        <div>
          <dt>Industry</dt>
          <dd>{company.industry}</dd>
        </div>
        <div>
          <dt>Team</dt>
          <dd>{company.teamSize}</dd>
        </div>
      </dl>
      <p className="lead">{company.tagline}</p>
      <p className="prose">{company.about}</p>
      <h2>Owners</h2>
      <ul>
        {owners.map(({ name, email }) => (
          <li key={email}>
            {name}, {email}
            {isFreeEmail(email) && (
              <strong> (a free address, so ask for more proof)</strong>
            )}
          </li>
        ))}
      </ul>
      <h2>Published jobs</h2>
      {jobs.length === 0 && (
        <p>None yet. Wait for the first one before you approve.</p>
      )}
      <ul>
        {jobs.map((job) => (
          <li key={job.id}>
            <Link href={`/admin/jobs/${job.id}`}>{job.title}</Link>
            {job.hiddenAt ? " (hidden)" : job.running ? "" : " (closed)"}.{" "}
            {job.summary}
          </li>
        ))}
      </ul>
      <h2>Decide</h2>
      <CompanyDecisionForm key={standing} id={company.id} standing={standing} />
      <h2>History</h2>
      <AdminLog events={history} />
    </>
  );
}
