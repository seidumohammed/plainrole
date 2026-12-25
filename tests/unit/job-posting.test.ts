import { expect, it } from "vitest";
import type { Company, Job } from "@/db/schema";
import { jobPosting, scriptJson } from "@/lib/job-posting";

const company = { name: "Acme Example" } as Company;
const job = {
  id: "1",
  status: "open",
  title: "Baker",
  summary: "Bake bread & cakes",
  duties: ["Bake"],
  needs: [],
  benefits: [],
  contract: "permanent",
  payMin: 1350,
  payMax: 1425,
  currency: "GBP",
  payPeriod: "hour",
  workplace: "on_site",
  city: "Leeds",
  country: "GB",
  remoteCountries: [],
  hours: "part_time",
  closesAt: new Date("2027-01-15T00:00:00Z"),
  publishedAt: new Date("2026-12-20T09:00:00Z"),
} as unknown as Job;

it("has every field Google asks for", () => {
  expect(jobPosting(job, company)).toMatchObject({
    title: "Baker",
    datePosted: "2026-12-20T09:00:00.000Z",
    validThrough: "2027-01-15T00:00:00.000Z",
    description:
      "<p>Bake bread &amp; cakes</p><p>What you will do</p><ul><li>Bake</li></ul>",
    hiringOrganization: { name: "Acme Example" },
    jobLocation: {
      address: { addressLocality: "Leeds", addressCountry: "GB" },
    },
    baseSalary: {
      currency: "GBP",
      value: { minValue: 13.5, maxValue: 14.25, unitText: "HOUR" },
    },
    employmentType: ["PART_TIME"],
  });
});

it("says where remote applicants may live, and gives no office", () => {
  const posting = jobPosting(
    {
      ...job,
      workplace: "remote",
      city: null,
      country: null,
      remoteCountries: ["GB", "GH"],
    },
    company,
  );
  expect(posting).toMatchObject({
    jobLocationType: "TELECOMMUTE",
    applicantLocationRequirements: [{ name: "GB" }, { name: "GH" }],
  });
  expect(posting).not.toHaveProperty("jobLocation");
});

it("is never made for a job from another site, which forbids it", () => {
  expect(jobPosting({ ...job, source: "himalayas" }, company)).toBeNull();
});

it("is left out once the job has closed", () => {
  expect(jobPosting({ ...job, status: "closed" }, company)).toBeNull();
});

it("cannot be used to add a script to the page", () => {
  const title = "</script><script>alert(1)</script>";
  const text = scriptJson(jobPosting({ ...job, title }, company));
  expect(text).not.toContain("<");
  expect(JSON.parse(text).title).toBe(title);
});
