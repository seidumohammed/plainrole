import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { JobItem } from "@/components/job-item";
import { Until } from "@/components/until";
import { getDb } from "@/db";
import { getCompany } from "@/db/queries";
import { countryName } from "@/lib/format";

// Stored in the same way as the job pages.
export const revalidate = 600;

export function generateStaticParams() {
  return [];
}

const findCompany = cache((slug: string) => getCompany(getDb(), slug));

export async function generateMetadata({
  params,
}: PageProps<"/companies/[slug]">): Promise<Metadata> {
  const found = await findCompany((await params).slug);
  if (!found) return { title: "Company not found" };
  return { title: found.company.name, description: found.company.tagline };
}

export default async function CompanyPage({
  params,
}: PageProps<"/companies/[slug]">) {
  const found = await findCompany((await params).slug);
  if (!found) notFound();
  const { company, jobs } = found;
  return (
    <>
      <h1>{company.name}</h1>
      <p className="lead">{company.tagline}</p>
      <p className="prose">{company.about}</p>
      <dl className="details across">
        <div>
          <dt>Industry</dt>
          <dd>{company.industry}</dd>
        </div>
        <div>
          <dt>Main office</dt>
          <dd>
            {company.city}, {countryName(company.country)}
          </dd>
        </div>
        <div>
          <dt>Team</dt>
          <dd>{company.teamSize}</dd>
        </div>
      </dl>
      <h2>Open jobs</h2>
      {jobs.length === 0 && <p>There are no open jobs at the moment.</p>}
      <div>
        {jobs.map((job) => (
          <Until key={job.slug} moment={job.closesAt!.toISOString()}>
            <JobItem job={job} showCompany={false} />
          </Until>
        ))}
      </div>
    </>
  );
}
