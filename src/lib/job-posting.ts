import type { Company, Job } from "@/db/schema";
import { smallUnits } from "./format";

const units = { hour: "HOUR", month: "MONTH", year: "YEAR" };
const types = { full_time: "FULL_TIME", part_time: "PART_TIME" };

/**
 * The job as search engines read it, in the schema.org JobPosting form.
 * The site asks not to be listed, so this shows how it is done and no more.
 */
export function jobPosting(job: Job, company: Company) {
  if (
    // Outside jobs come from a site that does not allow this for its jobs.
    job.source ||
    job.status !== "open" ||
    !job.closesAt ||
    !job.publishedAt ||
    !job.payMin ||
    !job.payMax ||
    !job.currency ||
    !job.payPeriod ||
    !job.hours
  )
    return null;
  const unit = smallUnits(job.currency);
  const section = (title: string, items: string[]) =>
    items.length
      ? `<p>${title}</p><ul>${items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`
      : "";
  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description:
      `<p>${escapeHtml(job.summary)}</p>` +
      section("What you will do", job.duties) +
      section("What you need", job.needs) +
      section("What you get", job.benefits),
    identifier: {
      "@type": "PropertyValue",
      name: company.name,
      value: job.id,
    },
    datePosted: job.publishedAt.toISOString(),
    validThrough: job.closesAt.toISOString(),
    employmentType: [
      types[job.hours],
      ...(job.contract === "temporary" ? ["TEMPORARY"] : []),
    ],
    hiringOrganization: { "@type": "Organization", name: company.name },
    ...(job.workplace === "remote" || job.workplace === "remote_worldwide"
      ? {
          jobLocationType: "TELECOMMUTE",
          ...(job.remoteCountries.length && {
            applicantLocationRequirements: job.remoteCountries.map((name) => ({
              "@type": "Country",
              name,
            })),
          }),
        }
      : {
          jobLocation: {
            "@type": "Place",
            address: {
              "@type": "PostalAddress",
              addressLocality: job.city,
              addressCountry: job.country,
            },
          },
        }),
    baseSalary: {
      "@type": "MonetaryAmount",
      currency: job.currency,
      value: {
        "@type": "QuantitativeValue",
        minValue: job.payMin / unit,
        maxValue: job.payMax / unit,
        unitText: units[job.payPeriod],
      },
    },
    directApply: false,
  };
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * JSON that is safe inside a script tag. Without this, a job title holding
 * "</script>" would end the tag, and the rest would run as part of the page.
 */
export const scriptJson = (value: unknown) =>
  JSON.stringify(value).replace(/</g, "\\u003c");
