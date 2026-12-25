import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadSample } from "../../sample/load";
import { countOpenJobs, searchJobs, waysOut } from "@/db/search";
import { companies, jobs } from "@/db/schema";
import { categories, kindsOf } from "@/lib/categories";
import { readFilters, WORKPLACES } from "@/lib/filters";
import { freshDatabase } from "../databases";

let { db, pool } = {} as Awaited<ReturnType<typeof freshDatabase>>;
type Values = Parameters<typeof readFilters>[0];
const search = (values: Values, page?: number) =>
  searchJobs(db, readFilters(values), page);
/** Every result, from all pages. */
const everyJob = async (values: Values) => {
  const first = await search(values);
  const rest = await Promise.all(
    Array.from({ length: first.pages - 1 }, (_, n) => search(values, n + 2)),
  );
  return [first, ...rest].flatMap((page) => page.jobs);
};

beforeAll(async () => {
  ({ db, pool } = await freshDatabase("plainrole_test"));
  await loadSample(db, new Date());
});
afterAll(() => pool?.end());

describe("finding the right jobs", () => {
  // The fixed list of searches from the plan. The first result must match.
  it.each([
    ["chef", /Chef/],
    ["head chef", /^Head Chef$/],
    ["payroll", /^Payroll/],
    ["accounting", /Accountant|Bookkeeper/],
    ["developers", /Developer/],
    ["react", /^Front-end Developer$/],
    ["front end", /^Front-end Developer$/],
    ["node.js", /^Back-end Developer$/],
    ["SQL", /^Data Analyst$/],
    ["it", /^IT Support Technician$/],
    ["the IT support", /^IT Support Technician$/],
    ["receptionist leeds", /^Receptionist$/],
    ["driver", /^Delivery Driver$/],
    ["driving licence", /^Delivery Driver$/],
    ["people adviser", /^People Adviser$/],
  ])("%s", async (q, title) => {
    const { jobs: found, words } = await search({ q });
    expect(found[0]?.title).toMatch(title);
    expect(words?.corrected).toBe(false);
  });

  it.each([
    ["acountant", "accountant", /Accountant/],
    ["recepsionist", "receptionist", /Receptionist/],
    ["developper", "developer", /Developer/],
    ["manger", "manager", /Manager/],
    ["cheff", "chef", /Chef/],
    ["bookeeper", "bookkeeper", /Bookkeeper/],
    ["head cheff", "head chef", /^Head Chef$/],
    ["oakholow", "oakhollow", /./],
  ])("corrects %s to %s", async (q, shown, title) => {
    const { jobs: found, words } = await search({ q });
    expect(words).toMatchObject({ shown, corrected: true });
    expect(found[0]?.title).toMatch(title);
  });

  it("does not correct a word that is only in a description", async () => {
    const { words, choices } = await search({ q: "allergens" });
    expect(words?.corrected).toBe(false);
    expect(choices.total).toBeGreaterThan(0);
  });

  it("finds nothing for nonsense, without guessing", async () => {
    for (const q of ["xqzzt", "c++", "zzzz chef"])
      expect((await search({ q })).choices.total, q).toBe(0);
  });

  it("puts a match in the title above one in the description", async () => {
    const titles = (await search({ q: "payroll" })).jobs.map((j) => j.title);
    const last = titles.findLastIndex((title) => /payroll/i.test(title));
    expect(titles.slice(0, last + 1).every((t) => /payroll/i.test(t))).toBe(
      true,
    );
  });

  it("finds a renamed company by its new name", async () => {
    const own = eq(companies.slug, "quillfern");
    await db.update(companies).set({ name: "Zebedee Labs" }).where(own);
    expect((await search({ q: "zebedee" })).choices.total).toBeGreaterThan(0);
    expect((await search({ q: "quillfern" })).choices.total).toBe(0);
    await db.update(companies).set({ name: "Quillfern Systems" }).where(own);
  });

  it("does not learn words from drafts", async () => {
    const [company] = await db.select().from(companies).limit(1);
    await db.insert(jobs).values({
      companyId: company!.id,
      slug: "secret",
      title: "Zoologist",
    });
    const { words, choices } = await search({ q: "zoologyst" });
    expect(words?.corrected).toBe(false);
    expect(choices.total).toBe(0);
  });

  it.each([
    "'",
    "\\",
    "'; drop table jobs; --",
    "a:* & !b | (c)",
    "<->",
    "%_%",
    "!!!",
    "🙂",
    "ä ö ü",
    "x ".repeat(50),
  ])("survives odd input: %s", async (q) => {
    await expect(search({ q })).resolves.toBeTruthy();
    expect(await countOpenJobs(db)).toBeGreaterThan(100);
  });
});

const tech = /Developer|Engineer|^IT |Test/;

describe("filters", () => {
  it.each<[Values, (job: Awaited<ReturnType<typeof everyJob>>[0]) => boolean]>([
    [{ hours: "part_time" }, (job) => job.hours === "part_time"],
    [{ work: "remote" }, (job) => job.workplace === "remote"],
    [{ work: "remote_worldwide" }, (job) => /worldwide/.test(job.workplace!)],
    [{ remote: "1" }, (job) => job.workplace!.startsWith("remote")],
    [{ work: ["on_site", "hybrid"] }, (job) => job.city !== null],
    [
      { place: "GB" },
      (job) =>
        job.country === "GB" ||
        job.remoteCountries.includes("GB") ||
        job.workplace === "remote_worldwide",
    ],
    [
      { category: "hospitality" as string, kind: "x" },
      () => true, // Not a category, so it is ignored.
    ],
    [{ category: "technology" }, (job) => tech.test(job.title)],
    [{ kind: "it_support" }, (job) => /^IT /.test(job.title)],
    [{ place: "GB:Leeds" }, (job) => job.city === "Leeds"],
    [
      { pay: "GBP-year", from: "40000" },
      (job) =>
        job.currency === "GBP" &&
        job.payPeriod === "year" &&
        job.payMax! >= 4_000_000,
    ],
  ])("%j gives only and all matching jobs", async (values, matches) => {
    const found = await everyJob(values);
    const expected = (await everyJob({})).filter(matches);
    expect(found.length).toBeGreaterThan(0);
    expect(found.map((job) => job.slug).sort()).toEqual(
      expected.map((job) => job.slug).sort(),
    );
  });

  it("sorts by closing date", async () => {
    const ends = (await everyJob({ sort: "closing" })).map((job) =>
      job.closesAt!.getTime(),
    );
    expect(ends).toEqual([...ends].sort((a, b) => a - b));
  });
});

describe("the number beside each choice", () => {
  // Counted for real: tick the choice, then compare with what was promised.
  it.each<Values>([
    {},
    { q: "accountant" },
    { place: "GB", hours: "full_time" },
    { level: ["mid", "senior"], posted: "14" },
    { pay: "GBP-year", from: "30000", work: "remote_worldwide" },
    { category: "technology", kind: "web", place: "GB" },
    { category: "finance", work: ["hybrid", "remote"] },
  ])("is true for %j", async (values) => {
    const { choices } = await search(values);
    const total = async (extra: Values) =>
      (await search({ ...values, ...extra })).choices.total;
    expect(await total({})).toBe((await everyJob(values)).length);
    for (const value of ["full_time", "part_time"])
      expect(await total({ hours: value }), value).toBe(
        choices.counts[`hours:${value}`] ?? 0,
      );
    for (const value of ["entry", "mid", "senior", "lead"])
      expect(await total({ level: value }), value).toBe(
        choices.counts[`level:${value}`] ?? 0,
      );
    for (const value of ["permanent", "fixed_term", "temporary"])
      expect(await total({ contract: value }), value).toBe(
        choices.counts[`contract:${value}`] ?? 0,
      );
    for (const value of ["1", "7", "14"])
      expect(await total({ posted: value }), value).toBe(
        choices.counts[`posted:${value}`],
      );
    for (const value of WORKPLACES)
      expect(await total({ work: value }), value).toBe(
        choices.counts[`work:${value}`] ?? 0,
      );
    for (const { value: category } of categories)
      for (const { value: kind } of kindsOf(category))
        if (choices.counts[`category:${kind}`])
          expect(await total({ category, kind }), kind).toBe(
            choices.counts[`category:${kind}`],
          );
    expect(await total({ place: "AQ" }), "a country nobody names").toBe(
      choices.worldwide,
    );
    for (const { country, city, jobs: promised } of choices.places)
      expect(
        await total({ place: city ? `${country}:${city}` : country }),
      ).toBe(promised);
    for (const { currency, period, jobs: promised } of choices.pay)
      expect(
        await total({ pay: `${currency}-${period}`, from: undefined }),
      ).toBe(promised);
  });
});

describe("an empty result", () => {
  it("says what to remove, and the promise is true", async () => {
    const values = { q: "chef", level: "senior", place: "GB" };
    const { choices, waysOut: ways } = await search(values);
    expect(choices.total).toBe(0);
    expect(ways.length).toBeGreaterThan(0);
    for (const { part, jobs: promised } of ways) {
      const name = part === "words" ? "q" : part;
      const { choices: after } = await search({ ...values, [name]: undefined });
      expect(after.total, part).toBe(promised);
    }
  });

  it("offers nothing when only one part is in use", async () => {
    expect(await waysOut(db, readFilters({ q: "xqzzt" }), null)).toEqual([]);
  });
});
