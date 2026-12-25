import type { Job } from "@/db/schema";
import { countryName } from "@/lib/format";
import { writeAmount } from "@/lib/job-form";

/** A saved job as the text its form shows. */
export const jobFields = (
  job: Partial<Omit<Job, "currency">> & { currency?: string | null },
): Record<string, string> => ({
  title: job.title ?? "",
  summary: job.summary ?? "",
  kind: job.kind ?? "",
  contract: job.contract ?? "permanent",
  level: job.level ?? "mid",
  payMin: writeAmount(job.payMin ?? null, job.currency ?? null),
  payMax:
    job.payMax === job.payMin
      ? ""
      : writeAmount(job.payMax ?? null, job.currency ?? null),
  currency: job.currency ?? "GBP",
  payPeriod: job.payPeriod ?? "",
  workplace: job.workplace ?? "",
  hours: job.hours ?? "",
  city: job.city ?? "",
  country: job.country ?? "",
  remoteCountries: (job.remoteCountries ?? []).map(countryName).join("\n"),
  closesOn: job.closesOn ?? "",
  // Empty for a first job. The form then uses the zone of the browser.
  timeZone: job.timeZone ?? "",
  duties: (job.duties ?? []).join("\n"),
  needs: (job.needs ?? []).join("\n"),
  benefits: (job.benefits ?? []).join("\n"),
  hiringSteps: (job.hiringSteps ?? []).join("\n"),
  skills: (job.skills ?? []).join(", "),
  questions: (job.questions ?? []).join("\n"),
});
