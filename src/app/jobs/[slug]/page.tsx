import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { JobArticle } from "@/components/job-article";
import { OutsideJob } from "@/components/outside-job";
import { getDb } from "@/db";
import { getPublishedJob } from "@/db/queries";
import { jobPosting, scriptJson } from "@/lib/job-posting";
import { applicationsAreOpen } from "@/lib/settings";

// Stored after the first visit and made again at most every ten minutes.
export const revalidate = 600;

// An empty list means: build nothing now, store each page when first asked for.
export function generateStaticParams() {
  return [];
}

// The title and the page both need the job. This asks the database once.
const findJob = cache((slug: string) => getPublishedJob(getDb(), slug));

export async function generateMetadata({
  params,
}: PageProps<"/jobs/[slug]">): Promise<Metadata> {
  const found = await findJob((await params).slug);
  if (!found) return { title: "Job not found" };
  return {
    title: `${found.job.title} at ${found.job.employer ?? found.company?.name}`,
    description: found.job.summary,
  };
}

export default async function JobPage({ params }: PageProps<"/jobs/[slug]">) {
  const found = await findJob((await params).slug);
  if (!found) notFound();
  const { job, company } = found;
  const report = (
    <p className="report-link">
      <Link href={`/jobs/${job.slug}/report`} prefetch={false}>
        Report this job
      </Link>
    </p>
  );
  if (!company)
    return (
      <>
        <OutsideJob job={job} />
        {report}
      </>
    );
  const posting = jobPosting(job, company);
  return (
    <>
      {posting && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: scriptJson(posting) }}
        />
      )}
      <JobArticle
        job={job}
        company={company}
        canApply={applicationsAreOpen()}
      />
      {report}
    </>
  );
}
