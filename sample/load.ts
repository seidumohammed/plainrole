import { and, inArray, notExists, sql, eq } from "drizzle-orm";
import type { Database } from "../src/db/client";
import { companies, jobs, members, type Job } from "../src/db/schema";
import { guessKind } from "../src/lib/categories";
import { slugify } from "../src/lib/slug";
import { markets, sampleCompanies, type Country } from "./companies";
import {
  sampleBenefits,
  sampleSteps,
  sectorRoles,
  sharedRoles,
  type Role,
} from "./roles";

const DAY = 86_400_000;
const pick = <T>(list: readonly T[], index: number): T =>
  list[index % list.length]!;
const roundTo = (value: number, step: number) =>
  Math.round(value / step) * step;

function pay(role: Role, country: Country, hourly: boolean) {
  const { currency, factor, period } = markets[country];
  const payPeriod: NonNullable<Job["payPeriod"]> = hourly ? "hour" : period;
  const amount = (yearly: number) => {
    const local = yearly * factor;
    // Every sample currency has 100 small units, such as pence or pesewas.
    if (payPeriod === "hour") return roundTo(local / 1950, 0.25) * 100;
    if (payPeriod === "month")
      return roundTo(local / 12, local > 1_000_000 ? 1000 : 100) * 100;
    return roundTo(local, 500) * 100;
  };
  return {
    payMin: amount(role.pay[0]),
    payMax: amount(role.pay[1]),
    currency,
    payPeriod,
  };
}

/** The full set of sample jobs, dated around the given day. */
export function buildSample(now: Date) {
  const day = (offset: number) => new Date(now.getTime() + offset * DAY);
  const list = sampleCompanies.flatMap((company, c) => {
    const shared = [0, 1, 2, 3].map((n) =>
      pick(sharedRoles, c * 3 + n * 2 + (n >> 1)),
    );
    const roles = [...sectorRoles[company.sector], ...new Set(shared)];
    return roles.map((role, r) => {
      const n = c * 10 + r;
      const office = pick(company.offices, n + c);
      const hourly = role.hourly === true && r % 2 === 0;
      const status: Job["status"] =
        n % 60 === 11 ? "draft" : n % 30 === 7 ? "closed" : "open";
      // Steps of 7 and 11 spread the dates without any randomness, so the
      // same day always gives the same site.
      const published = status === "closed" ? -40 : -((n * 7) % 28) - r / 24;
      const closes = status === "closed" ? -5 : 2 + ((n * 11) % 40);
      const workplace: NonNullable<Job["workplace"]> = !role.desk
        ? "on_site"
        : pick(
            ["hybrid", "remote", "on_site", "hybrid", "remote_worldwide"],
            n,
          );
      const remote = workplace.startsWith("remote");
      return {
        companySlug: company.slug,
        slug: `${slugify(role.title)}-${company.slug}`,
        status,
        title: role.title,
        kind: guessKind(role.title),
        summary: role.summary,
        duties: role.duties,
        needs: role.needs,
        skills: role.skills,
        level: role.level,
        benefits: pick(sampleBenefits, n + c),
        hiringSteps: pick(sampleSteps, n),
        contract: pick(
          [
            "permanent",
            "permanent",
            "fixed_term",
            "permanent",
            "temporary",
          ] as const,
          n + c,
        ),
        ...pay(role, office.country, hourly),
        workplace,
        city: remote ? null : office.city,
        country: remote ? null : office.country,
        remoteCountries: workplace === "remote" ? [office.country] : [],
        hours: hourly ? ("part_time" as const) : ("full_time" as const),
        closesOn: day(closes).toISOString().slice(0, 10),
        timeZone: office.timeZone,
        publishedAt: status === "draft" ? null : day(published),
      };
    });
  });
  return list;
}

/** Adds the sample, or refreshes it if it is already there. */
export async function loadSample(db: Database, now: Date) {
  return db.transaction(async (tx) => {
    const saved = await tx
      .insert(companies)
      .values(
        sampleCompanies.map((company) => ({
          slug: company.slug,
          standing: "approved" as const,
          name: company.name,
          industry: company.industry,
          tagline: company.tagline,
          about: company.about,
          teamSize: company.teamSize,
          city: company.offices[0].city,
          country: company.offices[0].country,
        })),
      )
      .onConflictDoUpdate({
        target: companies.slug,
        set: {
          name: sql`excluded.name`,
          industry: sql`excluded.industry`,
          tagline: sql`excluded.tagline`,
          about: sql`excluded.about`,
          teamSize: sql`excluded.team_size`,
          city: sql`excluded.city`,
          country: sql`excluded.country`,
        },
      })
      .returning({ id: companies.id, slug: companies.slug });
    const ids = new Map(saved.map((company) => [company.slug, company.id]));

    const rows = buildSample(now);
    for (const { companySlug, ...job } of rows) {
      const values = { ...job, companyId: ids.get(companySlug)! };
      await tx
        .insert(jobs)
        .values(values)
        .onConflictDoUpdate({ target: jobs.slug, set: values });
    }
    return { companies: saved.length, jobs: rows.length };
  });
}

/**
 * Takes the invented companies and jobs away. Real jobs and invented ones must
 * never stand on one site. A company that somebody joined is left alone.
 */
export async function removeSample(db: Database) {
  const invented = db
    .select({ id: companies.id })
    .from(companies)
    .where(
      and(
        inArray(
          companies.slug,
          sampleCompanies.map(({ slug }) => slug),
        ),
        notExists(
          db
            .select({ one: sql`1` })
            .from(members)
            .where(eq(members.companyId, companies.id)),
        ),
      ),
    );
  return db.transaction(async (tx) => {
    await tx.delete(jobs).where(inArray(jobs.companyId, invented));
    const { rowCount } = await tx
      .delete(companies)
      .where(inArray(companies.id, invented));
    return rowCount ?? 0;
  });
}
