import { asc, eq, sql } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { getPublishedJob, listCompanies } from "@/db/queries";
import { jobRefreshes, jobs, jobSources } from "@/db/schema";
import { searchJobs } from "@/db/search";
import { readFilters } from "@/lib/filters";
import { himalayas } from "@/sources/himalayas";
import { jobicy } from "@/sources/jobicy";
import { teachingVacancies } from "@/sources/teaching-vacancies";
import {
  nextRefreshDue,
  refresh,
  refreshNow,
  staleSources,
} from "@/sources/refresh";
import { emptyTables, freshDatabase } from "../databases";
import { outside, pretendSource } from "../himalayas";
import { jobicyJob, pretendJobicy } from "../jobicy";
import { pretendTeaching, schoolJob } from "../teaching-vacancies";

let { db, pool } = {} as Awaited<ReturnType<typeof freshDatabase>>;
const run = (pages: Parameters<typeof pretendSource>[0]) =>
  refresh(db, himalayas(pretendSource(pages).ask, 0));
const makeDue = () => db.update(jobSources).set({ nextTryAt: sql`now()` });
const titles = async () =>
  (await db.select().from(jobs).orderBy(asc(jobs.title))).map((j) => j.title);
const row = async () => (await db.select().from(jobSources))[0]!;

beforeAll(async () => {
  ({ db, pool } = await freshDatabase("plainrole_test"));
  vi.spyOn(console, "log").mockImplementation(() => {});
});
beforeEach(async () => {
  await emptyTables(db);
  await db.delete(jobs);
  await db.delete(jobSources);
  await db.delete(jobRefreshes);
});
afterAll(() => pool?.end());

describe("reading the jobs of another site", () => {
  it("saves them once, and lets people find them", async () => {
    const one = outside("one", { locationRestrictions: ["Ghana"] });
    const two = outside("two", { title: "Nurse", companyName: "Fell Care" });
    expect(await run({ worldwide: [[two, two]], newest: [[one], [two]] })).toBe(
      true,
    );
    expect(await titles()).toEqual(["Nurse", "Product Designer"]);

    const find = async (values: Parameters<typeof readFilters>[0]) =>
      (await searchJobs(db, readFilters(values))).jobs.map((j) => j.title);
    expect(await find({ place: "GH" })).toHaveLength(2);
    expect(await find({ place: "KE" })).toEqual(["Nurse"]);
    expect(await find({ work: "remote", place: "GH" })).toEqual([
      "Product Designer",
    ]);
    expect(await find({ category: "health" })).toEqual(["Nurse"]);
    expect(await find({ q: "fell care" })).toEqual(["Nurse"]);
    const { jobs: all } = await searchJobs(db, readFilters({ q: "nurse" }));
    expect(all[0]).toMatchObject({
      companyName: "Fell Care",
      companySlug: null,
      source: "himalayas",
    });
    expect((await getPublishedJob(db, all[0]!.slug))!.company).toBeNull();
    expect(await listCompanies(db)).toEqual([]);
  });

  it("waits a day before it asks again", async () => {
    await run({ newest: [[outside("one")]] });
    const { ask, asked } = pretendSource({});
    expect(await refresh(db, himalayas(ask, 0))).toBe(false);
    expect(asked).toEqual([]);
    const wait = await nextRefreshDue(db, himalayas(ask));
    expect(wait / 3_600_000).toBeCloseTo(20, 1);
  });

  it("follows changes, but does not make an old job look new", async () => {
    await run({ newest: [[outside("one")]] });
    const [before] = await db.select().from(jobs);
    await makeDue();
    const later = outside("one", { title: "Lead Designer", pubDate: 1e10 });
    await run({ newest: [[later]] });
    const [after] = await db.select().from(jobs);
    expect(after).toMatchObject({
      id: before!.id,
      slug: before!.slug,
      title: "Lead Designer",
      publishedAt: before!.publishedAt,
    });
  });

  it("asks about jobs it did not see, and removes the closed ones", async () => {
    const [stays, goes, unpaid] = ["stays", "goes", "unpaid"].map((name) =>
      outside(name, { title: name }),
    ) as [ReturnType<typeof outside>, ReturnType<typeof outside>, never];
    await run({ newest: [[stays, goes, unpaid]] });
    await makeDue();
    await db.update(jobs).set({ checkedAt: sql`now() - interval '1 day'` });
    await run({
      newest: [[]],
      quiet: [stays, outside("unpaid", { minSalary: 0 })],
    });
    expect(await titles()).toEqual(["stays"]);
  });

  it("removes what has expired, or was not confirmed for days", async () => {
    await run({ newest: [[outside("old"), outside("lost")]] });
    await makeDue();
    await db
      .update(jobs)
      .set({ closesOn: "2020-01-01" })
      .where(sql`${jobs.sourceId} like '%old'`);
    await db
      .update(jobs)
      .set({ checkedAt: sql`now() - interval '4 days'` })
      .where(sql`${jobs.sourceId} like '%lost'`);
    // The source is down, and still nothing old stays on the site.
    const down = himalayas(async () => new Response("", { status: 500 }), 0);
    await expect(refresh(db, down)).rejects.toThrow("500");
    expect(await titles()).toEqual([]);
  });

  it("keeps the jobs when the source fails, and waits longer", async () => {
    await run({ newest: [[outside("one")]] });
    for (const [status, body] of [
      [429, {}],
      [200, { nothing: true }],
    ] as const) {
      await makeDue();
      const broken = himalayas(async () => Response.json(body, { status }), 0);
      await expect(refresh(db, broken)).rejects.toThrow("Himalayas answered");
    }
    expect(await titles()).toHaveLength(1);
    expect((await row()).attempts).toBe(2);
    const wait = await nextRefreshDue(db, himalayas());
    expect(wait / 60_000).toBeCloseTo(30, 0);
  });

  it("lets one server do the work, and frees a turn that was cut off", async () => {
    const source = pretendSource({ newest: [[outside("one")]] });
    const results = await Promise.all(
      [1, 2, 3, 4].map(() => refresh(db, himalayas(source.ask, 0))),
    );
    expect(results.filter(Boolean)).toHaveLength(1);
    // As if the server had stopped in the middle.
    await db
      .update(jobSources)
      .set({ nextTryAt: sql`now() + interval '5 minutes'`, attempts: 1 })
      .where(eq(jobSources.name, "himalayas"));
    expect(await nextRefreshDue(db, himalayas())).toBeLessThanOrEqual(300_000);
  });
});

describe("several platforms", () => {
  const rounds = () =>
    db.select().from(jobRefreshes).orderBy(asc(jobRefreshes.startedAt));
  const nurse = (changes = {}) =>
    outside("nurse", {
      title: "Nurse",
      companyName: "Fell Care",
      locationRestrictions: ["Ireland"],
      ...changes,
    });

  it("asks Jobicy about many jobs at once, and trusts only clear answers", async () => {
    const all = [1, 2, 3].map((id) =>
      jobicyJob(id, { jobTitle: `Nurse ${id}` }),
    );
    await refresh(db, jobicy(pretendJobicy([[all[0]!], all.slice(1)]).ask, 0));
    expect(await titles()).toHaveLength(3);
    await makeDue();
    await db.update(jobs).set({ checkedAt: sql`now() - interval '1 day'` });
    const next = pretendJobicy([[]], { 1: "active", 2: "closed" });
    await refresh(db, jobicy(next.ask, 0));
    // Job 3 has no answer yet, so it stays for now, but not as confirmed.
    expect(await titles()).toEqual(["Nurse 1", "Nurse 3"]);
    expect(next.asked).toEqual(["/api/jobs", "/api/jobs/status"]);
    const fresh = await db.$count(
      jobs,
      sql`${jobs.checkedAt} > now() - interval '1 hour'`,
    );
    expect(fresh).toBe(1);
  });

  it("shows a job once when two platforms have it", async () => {
    await run({ newest: [[nurse()]] });
    const again = [
      jobicyJob(1),
      jobicyJob(2, { jobGeo: "USA" }),
      jobicyJob(3, { companyName: "Other Care" }),
    ];
    await refresh(db, jobicy(pretendJobicy([again]).ask, 0));
    const all = await db.select().from(jobs);
    expect(
      all.map(({ source, sourceId }) => `${source}${sourceId}`).sort(),
    ).toEqual(["jobicy2", "jobicy3", `himalayas${nurse().guid}`].sort());
  });

  it("removes a copy that slipped in at the same moment", async () => {
    await refresh(db, jobicy(pretendJobicy([[jobicyJob(1)]]).ask, 0));
    await db.update(jobs).set({ employer: "Somebody else" });
    await run({ newest: [[nurse()]] });
    await db.update(jobs).set({ employer: "Fell Care" });
    await makeDue();
    await run({ newest: [[nurse()]] });
    const all = await db.select().from(jobs);
    expect(all.map(({ source }) => source)).toEqual(["jobicy"]);
  });

  it("leaves the jobs of the other platform alone", async () => {
    await run({ newest: [[outside("one")]] });
    await refresh(db, jobicy(pretendJobicy([[jobicyJob(1)]]).ask, 0));
    await makeDue();
    await db.update(jobs).set({ checkedAt: sql`now() - interval '1 day'` });
    await refresh(db, jobicy(pretendJobicy([[]], { 1: "closed" }).ask, 0));
    expect(await titles()).toEqual(["Product Designer"]);
  });

  it("writes down each round, with its problem", async () => {
    const one = outside("one", { title: "one" });
    await run({ newest: [[one, outside("two", { title: "two" })]] });
    await makeDue();
    await db.update(jobs).set({ checkedAt: sql`now() - interval '1 day'` });
    await run({ newest: [[one, outside("three", { title: "three" })]] });
    await makeDue();
    const down = himalayas(async () => new Response("", { status: 500 }), 0);
    await expect(refresh(db, down)).rejects.toThrow();
    expect(await rounds()).toMatchObject([
      { added: 2, removed: 0, total: 2, problem: null },
      { added: 1, removed: 1, total: 2, problem: null },
      {
        total: null,
        problem: expect.stringMatching(/^Himalayas answered 500/),
      },
    ]);
  });

  it("does not bring a hidden job back", async () => {
    await run({ newest: [[outside("one")]] });
    await db.update(jobs).set({ hiddenAt: sql`now()` });
    await makeDue();
    await run({ newest: [[outside("one", { title: "New title" })]] });
    expect((await db.select().from(jobs))[0]).toMatchObject({
      title: "New title",
      hiddenAt: expect.any(Date),
    });
    expect((await searchJobs(db, readFilters({}))).jobs).toEqual([]);
  });

  it("can be asked for a round now, but not twice in an hour", async () => {
    expect(await refreshNow(db, "himalayas")).toBe(false);
    await run({ newest: [[outside("one")]] });
    expect(await refreshNow(db, "himalayas")).toBe(false);
    await db
      .update(jobSources)
      .set({ finishedAt: sql`now() - interval '2 hours'` });
    expect(await refreshNow(db, "himalayas")).toBe(true);
    expect(await nextRefreshDue(db, himalayas())).toBeLessThanOrEqual(0);
    // As if that round were running.
    await db.update(jobSources).set({
      attempts: 1,
      nextTryAt: sql`now() + interval '5 minutes'`,
    });
    expect(await refreshNow(db, "himalayas")).toBe(false);
  });

  it("tells the daily visit which platforms are still waiting", async () => {
    const both = ["himalayas", "jobicy"];
    expect(await staleSources(db, both)).toEqual(both);
    await run({ newest: [[outside("one")]] });
    expect(await staleSources(db, both)).toEqual(["jobicy"]);
    await db
      .update(jobSources)
      .set({ finishedAt: sql`now() - interval '1 day'` });
    expect(await staleSources(db, ["himalayas"])).toEqual(["himalayas"]);
    expect(await staleSources(db, [])).toEqual([]);
  });
});

describe("jobs in schools", () => {
  it("are saved on site, checked by name, and removed when gone", async () => {
    const [one, two] = [
      schoolJob("one"),
      schoolJob("two", { title: "Cleaner", occupationalCategory: "x" }),
    ];
    const run = (service: ReturnType<typeof pretendTeaching>) =>
      refresh(db, teachingVacancies(service.ask, 0));
    await run(pretendTeaching([one, two]));
    const find = async (values: Parameters<typeof readFilters>[0]) =>
      (await searchJobs(db, readFilters(values))).jobs.map((j) => j.title);
    expect(await find({ work: "on_site", place: "GB:Leeds" })).toHaveLength(2);

    await makeDue();
    // Both have left the newest pages, and one is still there by name.
    const service = pretendTeaching([], { one });
    await run(service);
    expect(service.asked).toContain("jobs/two.json");
    expect(await titles()).toEqual(["Maths Teacher"]);
  });
});

describe("AI training jobs", () => {
  it("are listed only when somebody picks them", async () => {
    await run({
      newest: [
        [outside("one"), outside("two", { title: "AI Trainer (Maths)" })],
      ],
    });
    const search = (values: Parameters<typeof readFilters>[0]) =>
      searchJobs(db, readFilters(values));
    const usual = await search({});
    expect(usual.jobs.map((j) => j.title)).toEqual(["Product Designer"]);
    expect(usual.choices.total).toBe(1);
    expect(usual.choices.counts["category:ai_training"]).toBe(1);
    expect((await search({ q: "trainer" })).choices.total).toBe(0);
    const picked = await search({ category: "ai_training" });
    expect(picked.jobs.map((j) => j.title)).toEqual(["AI Trainer (Maths)"]);
  });
});
