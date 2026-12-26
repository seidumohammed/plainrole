import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JobItem } from "@/components/job-item";
import { SearchForm } from "@/components/search-form";
import { getDb } from "@/db";
import { searchJobs } from "@/db/search";
import { jobsAddress, readFilters, usedParts, without } from "@/lib/filters";
import { CATEGORIES } from "@/lib/categories";
import { partName, placeName } from "@/lib/describe";
import { closingSoon, readPage } from "@/lib/format";
import { alertsAreOpen } from "@/lib/settings";

export async function generateMetadata({
  searchParams,
}: PageProps<"/jobs">): Promise<Metadata> {
  const values = await searchParams;
  const filters = readFilters(values);
  const page = readPage(values.page);
  const place = placeName(filters);
  return {
    title: [
      filters.category ? `${CATEGORIES[filters.category].label} jobs` : "Jobs",
      filters.words && ` for "${filters.words}"`,
      place && ` in ${place}`,
      page && page > 1 && `, page ${page}`,
    ]
      .filter(Boolean)
      .join(""),
  };
}

const jobCount = (jobs: number) => (jobs === 1 ? "1 job" : `${jobs} jobs`);

export default async function JobsPage({ searchParams }: PageProps<"/jobs">) {
  const values = await searchParams;
  const page = readPage(values.page);
  if (!page) notFound();
  const filters = readFilters(values);
  const { jobs, choices, words, pages, waysOut } = await searchJobs(
    getDb(),
    filters,
    page,
  );
  if (page > pages) notFound();
  const now = new Date();
  const aiTraining = choices.counts["category:ai_training"] ?? 0;
  const usesFilters = usedParts(filters).some((part) => part !== "posted");

  return (
    <>
      <h1>Jobs</h1>
      <SearchForm filters={filters} choices={choices}>
        <p role="status" className="count">
          {words?.corrected && choices.total > 0 && (
            <>
              Nothing matched &quot;{filters.words}&quot;. Showing results for{" "}
              <strong>{words.shown}</strong>.{" "}
            </>
          )}
          {jobCount(choices.total)}
        </p>
        {aiTraining > 0 && !filters.category && (
          <p className="quiet">
            Not counting {jobCount(aiTraining)} in AI training.{" "}
            <Link
              href={jobsAddress({ ...filters, category: "ai_training" })}
              rel="nofollow"
            >
              Show only those
            </Link>
          </p>
        )}
        {alertsAreOpen() && usesFilters && (
          <p>
            <Link
              href={jobsAddress(filters).replace("/jobs", "/alerts/new")}
              rel="nofollow"
            >
              Email me new jobs like these
            </Link>
          </p>
        )}
        <h2 className="sr-only">Results</h2>
        {choices.total === 0 && (
          <div className="no-results">
            <p>No open jobs match this search.</p>
            {waysOut.length > 0 && (
              <ul>
                {waysOut.map(({ part, jobs: found }) => (
                  <li key={part}>
                    <Link href={jobsAddress(without(filters, part))}>
                      Remove {partName(filters, part)}
                    </Link>{" "}
                    to see {jobCount(found)}
                  </li>
                ))}
              </ul>
            )}
            {usedParts(filters).length > 0 && (
              <p>
                <Link href="/jobs">See all open jobs</Link>
              </p>
            )}
          </div>
        )}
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
        {pages > 1 && (
          <nav className="pager" aria-label="Pages of jobs">
            {page > 1 ? (
              <Link href={jobsAddress(filters, page - 1)}>Previous page</Link>
            ) : (
              <span />
            )}
            <span>
              Page {page} of {pages}
            </span>
            {page < pages ? (
              <Link href={jobsAddress(filters, page + 1)}>Next page</Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </SearchForm>
    </>
  );
}
