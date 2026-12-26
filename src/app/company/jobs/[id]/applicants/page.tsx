import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { readStep } from "@/applications/steps";
import { getJob } from "@/company/jobs";
import { requireMember } from "@/company/session";
import { ApplicantList } from "@/components/applicant-list";
import { getDb } from "@/db";
import { readPage } from "@/lib/format";

export const metadata: Metadata = { title: "Applicants" };

export default async function ApplicantsPage({
  params,
  searchParams,
}: PageProps<"/company/jobs/[id]/applicants">) {
  const member = await requireMember();
  const found = await getJob(getDb(), member, (await params).id);
  const asked = await searchParams;
  const step = asked.step === undefined ? "new" : readStep(asked.step);
  const page = readPage(asked.page);
  if (!found || !step || !page) notFound();
  const { job } = found;
  return (
    <>
      <h1>Applicants</h1>
      <p className="job-company">
        <Link href={`/company/jobs/${job.id}`}>{job.title}</Link>
      </p>
      <div className="applicants-alone">
        <ApplicantList {...{ member, step, page }} jobId={job.id} />
      </div>
    </>
  );
}
