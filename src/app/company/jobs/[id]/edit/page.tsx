import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { jobFields } from "@/company/job-fields";
import { getJob } from "@/company/jobs";
import { requireMember } from "@/company/session";
import { JobForm } from "@/components/job-form";
import { getDb } from "@/db";
import { countryOptions, CURRENCIES, timeZoneOptions } from "@/lib/places";

export const metadata: Metadata = { title: "Edit job" };

export default async function EditJobPage({
  params,
}: PageProps<"/company/jobs/[id]/edit">) {
  const member = await requireMember("edit jobs");
  const found = await getJob(getDb(), member, (await params).id);
  if (!found) notFound();
  const { job, stage } = found;
  if (stage === "closed") redirect(`/company/jobs/${job.id}`);
  return (
    <>
      <h1>Edit job</h1>
      {stage === "open" && (
        <p>This job is public. Changes appear as soon as you save them.</p>
      )}
      <JobForm
        id={job.id}
        version={job.version}
        status={job.status}
        start={jobFields(job)}
        countries={countryOptions()}
        currencies={CURRENCIES}
        timeZones={timeZoneOptions()}
      />
    </>
  );
}
