import type { Metadata } from "next";
import { jobFields } from "@/company/job-fields";
import { usualValues } from "@/company/jobs";
import { requireMember } from "@/company/session";
import { JobForm } from "@/components/job-form";
import { getDb } from "@/db";
import { countryOptions, CURRENCIES, timeZoneOptions } from "@/lib/places";

export const metadata: Metadata = { title: "Write a job" };

export default async function NewJobPage() {
  const member = await requireMember("edit jobs");
  const usual = await usualValues(getDb(), member);
  return (
    <>
      <h1>Write a job</h1>
      <JobForm
        id={null}
        version={1}
        status="draft"
        start={jobFields(usual ?? {})}
        countries={countryOptions()}
        currencies={CURRENCIES}
        timeZones={timeZoneOptions()}
      />
    </>
  );
}
