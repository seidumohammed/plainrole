import Link from "next/link";
import { connection } from "next/server";
import { JobItem } from "@/components/job-item";
import { getDb } from "@/db";
import { listCompanies } from "@/db/queries";
import { countChoices, findJobs } from "@/db/search";
import { categories, kindsOf } from "@/lib/categories";
import { readFilters } from "@/lib/filters";
import { closingSoon } from "@/lib/format";

export default async function HomePage() {
  // Made fresh for each visit, so "Closes tomorrow" is always true.
  await connection();
  const db = getDb();
  const [jobs, choices, companies] = await Promise.all([
    findJobs(db, readFilters({}), null, 1, 6),
    countChoices(db, readFilters({}), null),
    listCompanies(db),
  ]);
  const now = new Date();
  const hiring = companies.filter((company) => company.openJobs > 0);
  const work = categories
    .map(({ value, label }) => ({
      value,
      label,
      jobs: kindsOf(value).reduce(
        (sum, kind) => sum + (choices.counts[`category:${kind.value}`] ?? 0),
        0,
      ),
    }))
    .filter((category) => category.jobs > 0);

  return (
    <>
      <section className="hero">
        <h1>Pay, place, hours, closing date. Then the rest.</h1>
        <p>
          Every job here starts with the same four facts, so you can decide in
          seconds whether to keep reading.
        </p>
        <form className="home-search" action="/jobs" role="search">
          <label>
            <span>Job title, skill or company</span>
            <input type="search" name="q" maxLength={100} autoComplete="off" />
          </label>
          <button className="button">Search</button>
        </form>
        <p>
          <Link href="/jobs">See all {choices.total} jobs</Link>
        </p>
      </section>

      <section aria-labelledby="work">
        <h2 id="work">Kinds of work</h2>
        <ul className="company-names">
          {work.map(({ value, label, jobs: found }) => (
            <li key={value}>
              <Link href={`/jobs?category=${value}`}>{label}</Link>{" "}
              <span className="quiet">{found}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="newest">
        <h2 id="newest">Newest jobs</h2>
        <ul className="plain-list">
          {jobs.map((job) => (
            <li key={job.slug}>
              <JobItem
                job={job}
                soon={
                  job.closesOn && closingSoon(job.closesOn, job.timeZone, now)
                }
              />
            </li>
          ))}
        </ul>
      </section>

      {hiring.length > 0 && (
        <section aria-labelledby="companies">
          <h2 id="companies">Companies hiring</h2>
          <ul className="company-names">
            {hiring.map((company) => (
              <li key={company.slug}>
                <Link href={`/companies/${company.slug}`}>{company.name}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
