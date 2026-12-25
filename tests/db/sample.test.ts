import { afterAll, beforeAll, expect, it } from "vitest";
import { buildSample, loadSample, removeSample } from "../../sample/load";
import { countOpenJobs } from "@/db/search";
import { companies, jobs } from "@/db/schema";
import { freshDatabase } from "../databases";

let { db, pool } = {} as Awaited<ReturnType<typeof freshDatabase>>;
beforeAll(async () => {
  ({ db, pool } = await freshDatabase("plainrole_test"));
});
afterAll(() => pool?.end());

it("has 12 companies and 120 jobs with different addresses", () => {
  const sample = buildSample(new Date());
  expect(new Set(sample.map((job) => job.companySlug)).size).toBe(12);
  expect(new Set(sample.map((job) => job.slug)).size).toBe(120);
});

it("can be loaded again to move the dates forward, without copies", async () => {
  const longAgo = new Date(Date.now() - 60 * 86_400_000);
  await loadSample(db, longAgo);
  expect(await countOpenJobs(db)).toBe(0);
  await loadSample(db, new Date());
  expect(await countOpenJobs(db)).toBe(114);
  expect(await db.$count(jobs)).toBe(120);
});

it("can be taken away without touching a real company", async () => {
  await loadSample(db, new Date());
  await db.insert(companies).values({
    slug: "real",
    name: "Real",
    industry: "",
    tagline: "",
    about: "",
    teamSize: "",
    city: "",
    country: "GH",
  });
  expect(await removeSample(db)).toBe(12);
  expect(await db.$count(jobs)).toBe(0);
  expect(await db.$count(companies)).toBe(1);
  expect(await removeSample(db)).toBe(0);
});
