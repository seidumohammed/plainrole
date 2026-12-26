import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReportForm } from "@/components/report-form";
import { getDb } from "@/db";
import { getPublishedJob } from "@/db/queries";

export const metadata: Metadata = { title: "Report a job" };

export default async function ReportPage({
  params,
  searchParams,
}: PageProps<"/jobs/[slug]/report">) {
  const { slug } = await params;
  if ((await searchParams).done === "yes")
    return (
      <>
        <h1>Thank you</h1>
        <p role="status">
          A person will look at this job. We hide it if something is wrong.
        </p>
        <p>
          <Link href="/jobs">See all jobs</Link>
        </p>
      </>
    );
  const found = await getPublishedJob(getDb(), slug);
  if (!found) notFound();
  const { job, company } = found;
  return (
    <>
      <h1>Report a job</h1>
      <p className="job-company">
        <Link href={`/jobs/${slug}`}>{job.title}</Link>,{" "}
        {job.employer ?? company!.name}
      </p>
      <p>
        If you have sent money or bank details, tell your bank and the police
        first. We cannot get money back.
      </p>
      <ReportForm slug={slug} />
    </>
  );
}
