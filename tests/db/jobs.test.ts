import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getCompany, getPublishedJob, listCompanies } from "@/db/queries";
import { searchJobs } from "@/db/search";
import { companies, jobs } from "@/db/schema";
import { readFilters } from "@/lib/filters";
import { freshDatabase } from "../databases";

let { db, pool } = {} as Awaited<ReturnType<typeof freshDatabase>>;
let companyId = "";
const daysFromNow = (days: number) => new Date(Date.now() + days * 86_400_000);
const date = (days: number) => daysFromNow(days).toISOString().slice(0, 10);

const complete = () => ({
  companyId,
  slug: crypto.randomUUID(),
  title: "Baker",
  status: "open" as const,
  payMin: 1300,
  payMax: 1400,
  currency: "GBP",
  payPeriod: "hour" as const,
  workplace: "on_site" as const,
  city: "Leeds",
  country: "GB",
  kind: "hospitality",
  hours: "full_time" as const,
  closesOn: date(10),
  publishedAt: daysFromNow(-1),
});

const add = async (changes: Partial<typeof jobs.$inferInsert> = {}) => {
  const [job] = await db
    .insert(jobs)
    .values({ ...complete(), ...changes })
    .returning();
  return job!;
};

const list = (page = 1) => searchJobs(db, readFilters({}), page);

/** The name of the database rule that refused a change. */
const refusedBy = async (change: Promise<unknown>) => {
  try {
    await change;
  } catch (error) {
    return ((error as Error).cause as { constraint?: string }).constraint;
  }
  return "nothing";
};

beforeAll(async () => {
  ({ db, pool } = await freshDatabase("plainrole_test"));
});
afterAll(() => pool?.end());

beforeEach(async () => {
  await db.execute("truncate companies cascade");
  const [company] = await db
    .insert(companies)
    .values({
      slug: "acme",
      standing: "approved",
      name: "Acme Example",
      industry: "Shops",
      tagline: "",
      about: "",
      teamSize: "",
      city: "Leeds",
      country: "GB",
    })
    .returning();
  companyId = company!.id;
});

describe("rules kept by the database", () => {
  it.each([
    "payMin",
    "payMax",
    "currency",
    "payPeriod",
    "kind",
    "contract",
    "hours",
    "closesOn",
    "publishedAt",
  ] as const)("refuses to publish a job without %s", async (fact) => {
    expect(await refusedBy(add({ [fact]: null }))).toBe(
      "published_jobs_show_the_four_facts",
    );
  });

  it("lets a draft be incomplete", async () => {
    await db
      .insert(jobs)
      .values({ companyId, slug: "draft", title: "Not finished" });
  });

  it("needs an office, or says who can work from home", async () => {
    const rule = "published_jobs_have_a_place_or_are_remote";
    const nowhere = { city: null, country: null };
    const remoteCountries = ["GH"];
    for (const wrong of [
      { city: null },
      { country: null },
      { workplace: null },
      { remoteCountries },
      { ...nowhere, workplace: "remote" as const },
      { ...nowhere, workplace: "remote_worldwide" as const, remoteCountries },
      { workplace: "remote_worldwide" as const },
    ])
      expect(await refusedBy(add(wrong)), JSON.stringify(wrong)).toBe(rule);
    await add({ ...nowhere, workplace: "remote", remoteCountries });
    await add({ ...nowhere, workplace: "remote_worldwide" });
  });

  it("does not mix a company with another site", async () => {
    const rule = "jobs_come_from_a_company_or_a_source";
    expect(await refusedBy(add({ companyId: null }))).toBe(rule);
    expect(await refusedBy(add({ source: "elsewhere" }))).toBe(rule);
    expect(await refusedBy(add({ employer: "Somebody" }))).toBe(rule);
  });

  it("refuses a pay range that is upside down or empty", async () => {
    const rule = "pay_range_makes_sense";
    expect(await refusedBy(add({ payMin: 1500 }))).toBe(rule);
    expect(await refusedBy(add({ payMin: 0 }))).toBe(rule);
  });

  it.each([
    ["Europe/London", "2027-01-14", "2027-01-15T00:00:00.000Z"],
    ["Europe/London", "2027-07-14", "2027-07-14T23:00:00.000Z"],
    ["Australia/Sydney", "2027-01-14", "2027-01-14T13:00:00.000Z"],
    ["America/New_York", "2027-01-14", "2027-01-15T05:00:00.000Z"],
  ])("closes at midnight in %s on %s", async (timeZone, closesOn, expected) => {
    const job = await add({ timeZone, closesOn });
    expect(job.closesAt?.toISOString()).toBe(expected);
  });
});

describe("which jobs are listed", () => {
  it("shows only jobs that are open now", async () => {
    const shown = await add();
    await add({ status: "draft" });
    await add({ status: "closed" });
    await add({ publishedAt: daysFromNow(1) });
    // Still marked open, as if a closing job never ran.
    await add({ closesOn: date(-3) });

    const found = await list();
    expect(found.jobs.map((job) => job.slug)).toEqual([shown.slug]);
    expect(found.choices.total).toBe(1);
    expect((await listCompanies(db))[0]?.openJobs).toBe(1);
    expect((await getCompany(db, "acme"))?.jobs).toHaveLength(1);
  });

  it("shows every job once across pages, even with equal dates", async () => {
    const publishedAt = daysFromNow(-1);
    await db
      .insert(jobs)
      .values(
        Array.from({ length: 45 }, () => ({ ...complete(), publishedAt })),
      );
    const pages = await Promise.all([1, 2, 3].map((n) => list(n)));
    const slugs = pages.flatMap((page) => page.jobs.map((job) => job.slug));
    expect(pages[0]?.pages).toBe(3);
    expect(slugs).toHaveLength(45);
    expect(new Set(slugs).size).toBe(45);
  });

  it("puts the newest first", async () => {
    await add({ slug: "old", publishedAt: daysFromNow(-5) });
    await add({ slug: "new", publishedAt: daysFromNow(-1) });
    const { jobs: found } = await list();
    expect(found.map((job) => job.slug)).toEqual(["new", "old"]);
  });

  it("can read the list in index order, without sorting", async () => {
    const plan = await db.transaction(async (tx) => {
      // With a few rows PostgreSQL would rather read the whole table.
      await tx.execute(sql`set local enable_seqscan = off`);
      await tx.execute(sql`set local enable_bitmapscan = off`);
      await tx.execute(sql`set local enable_sort = off`);
      return tx.execute(
        sql`explain select id from jobs where status = 'open'
            order by published_at desc, id limit 20`,
      );
    });
    const text = JSON.stringify(plan.rows);
    expect(text).toContain("jobs_open_newest");
    expect(text).not.toContain("Sort");
  });
});

describe("one job", () => {
  it("can still be read after it closes", async () => {
    const { slug } = await add({ status: "closed" });
    expect((await getPublishedJob(db, slug))?.job.slug).toBe(slug);
  });

  it("is hidden while it is a draft or waiting to be published", async () => {
    const draft = await add({ status: "draft" });
    const later = await add({ publishedAt: daysFromNow(1) });
    expect(await getPublishedJob(db, draft.slug)).toBeNull();
    expect(await getPublishedJob(db, later.slug)).toBeNull();
    expect(await getPublishedJob(db, "' or 1=1 --")).toBeNull();
  });

  it("cannot lose its company", async () => {
    await add();
    expect(
      await refusedBy(
        db.delete(companies).where(eq(companies.id, companyId)).execute(),
      ),
    ).toBe("jobs_company_id_companies_id_fk");
  });
});
