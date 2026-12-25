import Link from "next/link";
import { connection } from "next/server";
import { JobItem } from "@/components/job-item";
import { getDb } from "@/db";
import { listCompanies } from "@/db/queries";
import { countOpenJobs, findJobs } from "@/db/search";
import { readFilters } from "@/lib/filters";
import { closingSoon } from "@/lib/format";

export default async function HomePage() {
  // Made fresh for each visit, so "Closes tomorrow" is always true.
  await connection();
  const db = getDb();
  const [jobs, total, companies] = await Promise.all([
    findJobs(db, readFilters({}), null, 1, 6),
    countOpenJobs(db),
    listCompanies(db),
  ]);
  const now = new Date();

  return (
    <>
      <section className="hero">
        <h1>Pay, place, hours, closing date. Then the rest.</h1>
        <p>
          Every job here answers the same four questions first, so you can
          decide in seconds whether to keep reading.
        </p>
        <form className="home-search" action="/jobs" role="search">
          <label>
            <span>Job title, skill or company</span>
            <input type="search" name="q" maxLength={100} autoComplete="off" />
          </label>
          <button className="button">Search</button>
        </form>
        <p>
          <Link href="/jobs">See all {total} jobs</Link>
        </p>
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

      <section aria-labelledby="companies">
        <h2 id="companies">Companies hiring</h2>
        <ul className="company-names">
          {companies
            .filter((company) => company.openJobs > 0)
            .map((company) => (
              <li key={company.slug}>
                <Link href={`/companies/${company.slug}`}>{company.name}</Link>
              </li>
            ))}
        </ul>
      </section>
    </>
  );
}
