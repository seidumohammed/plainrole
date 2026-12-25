import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  gt,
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
export const isOpen = and(
  eq(jobs.status, "open"),
  lte(jobs.publishedAt, sql`now()`),
  gt(jobs.closesAt, sql`now()`),
);

export const listed = {
  slug: jobs.slug,
  title: jobs.title,
  companyName: companies.name,
  companySlug: companies.slug,
  payMin: jobs.payMin,
  payMax: jobs.payMax,
  currency: jobs.currency,
  payPeriod: jobs.payPeriod,
  workplace: jobs.workplace,
  city: jobs.city,
  country: jobs.country,
  hours: jobs.hours,
  closesOn: jobs.closesOn,
  closesAt: jobs.closesAt,
  timeZone: jobs.timeZone,
};

// The id settles ties, so a job cannot appear on two pages or on none.
export const newestFirst = [desc(jobs.publishedAt), asc(jobs.id)];

// The search column is large and only useful inside the database.
const { search, ...jobColumns } = getTableColumns(jobs);

/** A published job, open or closed. Drafts are treated as missing. */
export async function getPublishedJob(db: Database, slug: string) {
  const [found] = await db
    .select({ job: jobColumns, company: companies })
    .from(jobs)
    .innerJoin(companies, eq(companies.id, jobs.companyId))
    .where(
      and(
        eq(jobs.slug, slug),
        ne(jobs.status, "draft"),
        lte(jobs.publishedAt, sql`now()`),
      ),
    );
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
    .groupBy(companies.id)
    .orderBy(asc(companies.name));
}

export async function getCompany(db: Database, slug: string) {
  const [company] = await db
    .select()
    .from(companies)
    .where(eq(companies.slug, slug));
  if (!company) return null;
  const open = await db
    .select(listed)
    .from(jobs)
    .innerJoin(companies, eq(companies.id, jobs.companyId))
    .where(and(eq(jobs.companyId, company.id), isOpen))
    .orderBy(...newestFirst);
  return { company, jobs: open };
}
