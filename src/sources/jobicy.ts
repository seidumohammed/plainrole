/**
 * Real remote jobs from jobicy.com. Its rules allow job boards that credit it,
 * link every Apply button to the address it gives, do not pass its jobs off as
 * their own, and read it at most once an hour.
 * https://jobicy.com/jobs-rss-feed
 *
 * Its feed holds one week. An older job can still be open, so we ask about
 * those by number.
 */
import {
  find,
  makeJob,
  reader,
  usualAsk,
  type Ask,
  type Source,
} from "./outside-job";

const ORIGIN = "https://jobicy.com";
const MOST_PAGES = 40;

const hours = { "full-time": "full_time", "part-time": "part_time" } as const;
const contracts = {
  contract: "contractor",
  internship: "internship",
} as const;
const levels = {
  "entry-level": "entry",
  junior: "entry",
  midweight: "mid",
  senior: "senior",
  director: "lead",
} as const;
const periods = { hourly: "hour", monthly: "month", yearly: "year" } as const;

export const readJobicy: Source["read"] = (from, now) => {
  const { raw, text, number, list } = reader(from);
  const id = number("id");
  const place = text("jobGeo");
  if (!id || !place) return null;
  const types = list("jobTypeSlugs");
  return makeJob(
    {
      source: "jobicy",
      sourceId: String(id),
      link: text("url"),
      origin: ORIGIN,
      title: text("jobTitle"),
      employer: text("companyName"),
      excerpt: text("jobExcerpt"),
      description: text("jobDescription"),
      categories: [list("jobIndustry").join(" ")],
      payMin: number("salaryMin"),
      payMax: number("salaryMax"),
      currency: raw.salaryCurrency,
      payPeriod: find(periods, raw.salaryPeriod),
      level: list("jobLevelSlugs")
        .map((name) => find(levels, name))
        .find(Boolean),
      hours: types.map((name) => find(hours, name)).find(Boolean),
      contract: types.map((name) => find(contracts, name)).find(Boolean),
      // A region such as "Europe" is no country, so such a job is left out. We
      // would have to guess which countries the employer means.
      countries:
        place === "Anywhere" ? [] : place.split(",").map((one) => one.trim()),
      published: new Date(text("pubDate")),
      expires: new Date(text("expiryDate")),
    },
    now,
  );
};

/** `ask` and `pause` are changed only by tests. */
export function jobicy(ask: Ask = usualAsk, pause = 1000): Source {
  const read = async (path: string) => {
    await new Promise((done) => setTimeout(done, pause));
    const response = await ask(`${ORIGIN}${path}`);
    if (!response.ok) throw new Error(`Jobicy answered ${response.status}`);
    const page = (await response.json()) as Record<string, unknown>;
    if (!Array.isArray(page.jobs))
      throw new Error("Jobicy answered without a list of jobs");
    return { jobs: page.jobs as unknown[], next: page.nextCursor };
  };
  return {
    name: "jobicy",
    read: readJobicy,
    async *pages() {
      let cursor = "";
      for (let page = 1; page <= MOST_PAGES; page++) {
        const { jobs, next } = await read(
          `/api/jobs?count=100${cursor && `&cursor=${encodeURIComponent(cursor)}`}`,
        );
        yield jobs;
        if (typeof next !== "string" || !next) break;
        cursor = next;
      }
    },
    checkSize: 100,
    async check(sourceIds) {
      const { jobs } = await read(
        `/api/jobs/status?ids=${sourceIds.join(",")}`,
      );
      const answers = new Map<string, "open" | "closed">();
      for (const job of jobs) {
        const { raw, number } = reader(job);
        const id = String(number("id"));
        // "unknown" is no answer. After three days without one, the job goes.
        if (raw.status === "active") answers.set(id, "open");
        if (raw.status === "closed") answers.set(id, "closed");
      }
      return answers;
    },
  };
}
