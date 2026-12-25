import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { ApplyForm } from "@/components/apply-forms";
import { FactLine } from "@/components/fact-line";
import { getDb } from "@/db";
import { getPublishedJob } from "@/db/queries";
import { applicationsAreOpen } from "@/lib/settings";

export const metadata: Metadata = { title: "Apply" };

export default async function ApplyPage({
  params,
}: PageProps<"/jobs/[slug]/apply">) {
  await connection();
  const { slug } = await params;
  const found = await getPublishedJob(getDb(), slug);
  if (!found) notFound();
  if (!applicationsAreOpen() || !found.company) redirect(`/jobs/${slug}`);
  const { job, company } = found;
  if (job.status !== "open" || job.closesAt! <= new Date())
    return (
      <>
        <h1>This job has closed</h1>
        <p>
          It takes no more applications.{" "}
          <Link href={`/companies/${company.slug}`}>
            See other jobs at {company.name}
          </Link>
          .
        </p>
      </>
    );
  return (
    <div className="job-page">
      <h1>Apply: {job.title}</h1>
      <p className="job-company">
        {company.name}. <Link href={`/jobs/${slug}`}>Read the job again</Link>
      </p>
      <FactLine job={job} />
      <ApplyForm slug={slug} company={company.name} questions={job.questions} />
    </div>
  );
}
