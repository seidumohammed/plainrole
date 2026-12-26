/**
 * Real remote jobs from himalayas.app. Its rules for this are: link every
 * Apply button to the address it gives, name it as the source, remove jobs
 * that have closed, and do not pass its jobs on to other job sites.
 * https://himalayas.app/api
 */
import {
  find,
  makeJob,
  reader,
  usualAsk,
  type Ask,
  type Source,
} from "./outside-job";

const ORIGIN = "https://himalayas.app";
const WORLDWIDE_PAGES = 80;
const NEWEST_PAGES = 60;

const hours = { "Full Time": "full_time", "Part Time": "part_time" } as const;
const contracts = {
  Contractor: "contractor",
  Temporary: "temporary",
  Intern: "internship",
} as const;
const levels = {
  "Entry-level": "entry",
  "Mid-level": "mid",
  Senior: "senior",
  Manager: "lead",
  Director: "lead",
  Executive: "lead",
} as const;
const periods = { hourly: "hour", monthly: "month", annual: "year" } as const;

export const readHimalayas: Source["read"] = (from, now) => {
  const { raw, text, number, list } = reader(from);
  const sourceId = text("guid");
  if (!URL.canParse(sourceId) || new URL(sourceId).origin !== ORIGIN)
    return null;
  const countries = list("locationRestrictions");
  // A job "anywhere" that wants some time zones only is not worldwide.
  const zones = Array.isArray(raw.timezoneRestrictions)
    ? raw.timezoneRestrictions.length
    : 0;
  if (countries.length === 0 && zones > 0 && zones < 24) return null;
  return makeJob(
    {
      source: "himalayas",
      sourceId,
      link: text("applicationLink"),
      origin: ORIGIN,
      title: text("title"),
      employer: text("companyName"),
      excerpt: text("excerpt"),
      description: text("description"),
      categories: [
        list("categories").join(" "),
        list("parentCategories").join(" "),
      ],
      payMin: number("minSalary"),
      payMax: number("maxSalary"),
      currency: raw.currency,
      payPeriod: find(periods, raw.salaryPeriod),
      level: list("seniority")
        .map((name) => find(levels, name))
        .find(Boolean),
      hours: find(hours, raw.employmentType),
      contract: find(contracts, raw.employmentType),
      countries,
      published: new Date((number("pubDate") ?? 0) * 1000),
      expires: new Date((number("expiryDate") ?? 0) * 1000),
    },
    now,
  );
};

/** `ask` and `pause` are changed only by tests. */
export function himalayas(ask: Ask = usualAsk, pause = 1000): Source {
  const get = async (path: string) => {
    // One question a second is well inside what they allow.
    await new Promise((done) => setTimeout(done, pause));
    return ask(`${ORIGIN}${path}`);
  };
  const read = async (path: string) => {
    const response = await get(path);
    if (!response.ok)
      throw new Error(`Himalayas answered ${response.status} to ${path}`);
    const page = (await response.json()) as {
      jobs?: unknown;
      nextCursor?: unknown;
    };
    if (!Array.isArray(page.jobs))
      throw new Error("Himalayas answered without a list of jobs");
    return { jobs: page.jobs as unknown[], next: page.nextCursor };
  };

  return {
    name: "himalayas",
    read: readHimalayas,
    /** All jobs open to the whole world, then the newest of every kind. */
    async *pages() {
      for (let page = 1; page <= WORLDWIDE_PAGES; page++) {
        const { jobs } = await read(
          `/jobs/api/search?worldwide=true&limit=20&page=${page}`,
        );
        if (jobs.length === 0) break;
        yield jobs;
      }
      let cursor = "";
      for (let page = 1; page <= NEWEST_PAGES; page++) {
        const { jobs, next } = await read(
          `/jobs/api?limit=20${cursor && `&cursor=${encodeURIComponent(cursor)}`}`,
        );
        yield jobs;
        if (typeof next !== "string" || !next) break;
        cursor = next;
      }
    },
    checkSize: 1,
    async check(sourceIds) {
      const [sourceId] = sourceIds as [string];
      const { pathname } = new URL(sourceId);
      const response = await get(`/jobs/api${pathname}`);
      if (response.status === 404 || response.status === 410)
        return new Map([[sourceId, "closed"]]);
      if (!response.ok)
        throw new Error(`Himalayas answered ${response.status} to a check`);
      const { job } = (await response.json()) as { job?: unknown };
      return new Map([[sourceId, job ? { job } : "closed"]]);
    },
  };
}
