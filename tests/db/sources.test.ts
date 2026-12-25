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
import { jobs, jobSources } from "@/db/schema";
import { searchJobs } from "@/db/search";
import { readFilters } from "@/lib/filters";
import { himalayas } from "@/sources/himalayas";
import { nextRefreshDue, refresh } from "@/sources/refresh";
import { emptyTables, freshDatabase } from "../databases";
import { outside, pretendSource } from "../himalayas";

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
