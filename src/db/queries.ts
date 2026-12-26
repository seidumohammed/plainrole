import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  getTableColumns,
  gt,
  isNull,
  lte,
  ne,
  sql,
} from "drizzle-orm";
import type { Database } from "./client";
import { companies, jobs } from "./schema";

/**
 * The only definition of a job people can still apply to. It compares the
 * closing time itself, so a late background job cannot leave old jobs listed.
 */
export const isRunning = and(
  eq(jobs.status, "open"),
  lte(jobs.publishedAt, sql`now()`),
  gt(jobs.closesAt, sql`now()`),
);

/**
 * Whether the public may see a job at all: its company is approved, and no
 * administrator has hidden it. A job from another site has no company here.
 */
const isShown = and(
  isNull(jobs.hiddenAt),
  sql`(${jobs.companyId} is null or ${jobs.companyId} in (
    select id from companies where standing = 'approved'))`,
);

export const isOpen = and(isRunning, isShown);

/** Jobs the public may read about. Drafts are treated as missing. */
const isPublished = and(
  isShown,
  ne(jobs.status, "draft"),
  lte(jobs.publishedAt, sql`now()`),
);

// A company appears once it has published a job, and never before.
const isPublic = (db: Database) =>
  exists(
    db
      .select({ one: sql`1` })
      .from(jobs)
      .where(and(eq(jobs.companyId, companies.id), isPublished)),
  );

export const listed = {
  slug: jobs.slug,
  title: jobs.title,
  companyName: sql<string>`coalesce(${jobs.employer}, ${companies.name})`,
  /** Null for a job from another site, which has no company page here. */
  companySlug: companies.slug,
  source: jobs.source,
  payMin: jobs.payMin,
  payMax: jobs.payMax,
  currency: jobs.currency,
  payPeriod: jobs.payPeriod,
  workplace: jobs.workplace,
  city: jobs.city,
  country: jobs.country,
  remoteCountries: jobs.remoteCountries,
  hours: jobs.hours,
  closesOn: jobs.closesOn,
  closesAt: jobs.closesAt,
  timeZone: jobs.timeZone,
};

// The id settles ties, so a job cannot appear on two pages or on none.
export const newestFirst = [desc(jobs.publishedAt), asc(jobs.id)];

// The search column is large and only useful inside the database.
export const { search, ...jobColumns } = getTableColumns(jobs);

/** A published job, open or closed. The company is null for outside jobs. */
export async function getPublishedJob(db: Database, slug: string) {
  const [found] = await db
    .select({ job: jobColumns, company: companies })
    .from(jobs)
    .leftJoin(companies, eq(companies.id, jobs.companyId))
    .where(and(eq(jobs.slug, slug), isPublished));
  return found ?? null;
}

export function listCompanies(db: Database) {
  return db
    .select({
      slug: companies.slug,
      name: companies.name,
      industry: companies.industry,
      tagline: companies.tagline,
      city: companies.city,
      country: companies.country,
      openJobs: count(jobs.id),
    })
    .from(companies)
    .leftJoin(jobs, and(eq(jobs.companyId, companies.id), isOpen))
    .where(isPublic(db))
    .groupBy(companies.id)
    .orderBy(asc(companies.name));
}

export async function getCompany(db: Database, slug: string) {
  const [company] = await db
    .select()
    .from(companies)
    .where(and(eq(companies.slug, slug), isPublic(db)));
  if (!company) return null;
  const open = await db
    .select(listed)
    .from(jobs)
    .innerJoin(companies, eq(companies.id, jobs.companyId))
    .where(and(eq(jobs.companyId, company.id), isOpen))
    .orderBy(...newestFirst);
  return { company, jobs: open };
}
