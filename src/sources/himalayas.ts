/**
 * Real remote jobs from himalayas.app. Its rules for this are: link every
 * Apply button to the address it gives, name it as the source, remove jobs
 * that have closed, and do not pass its jobs on to other job sites.
 * https://himalayas.app/api
 */
import type { jobs } from "@/db/schema";
import { guessKind } from "@/lib/categories";
import { dayIn, smallUnits } from "@/lib/format";
import { CURRENCIES, countryCode } from "@/lib/places";
import { slugify } from "@/lib/slug";
import { createHash } from "node:crypto";
import { plainLine, plainText } from "./plain-text";

export const NAME = "himalayas";
const ADDRESS = "https://himalayas.app";
const WORLDWIDE_PAGES = 80;
const NEWEST_PAGES = 60;

export type OutsideJob = Omit<
  typeof jobs.$inferInsert,
  "sourceId" | "companyId"
> & { sourceId: string };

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
/** Pay outside these limits is a typing mistake, such as "45" for a year. */
const likely = { hour: [1, 2000], month: [50, 5e6], year: [1000, 5e7] };

/** Offers to start a business, and calls to join a list, are not jobs. */
const notAJob =
  /^(start|launch|build)? ?your own\b|refer a friend|referral program|talent (pool|community|network)/i;

const find = <T>(table: Record<string, T>, key: unknown): T | undefined =>
  typeof key === "string" && Object.hasOwn(table, key) ? table[key] : undefined;
const words = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];

/**
 * One job from the source in our own form. Null means we cannot show it: its
 * pay is missing, it has expired, or something about it is unclear.
 */
export function readJob(from: unknown, now: Date): OutsideJob | null {
  if (typeof from !== "object" || from === null) return null;
  const raw = from as Record<string, unknown>;
  const text = (name: string) =>
    typeof raw[name] === "string" ? raw[name] : "";
  const number = (name: string) =>
    typeof raw[name] === "number" && Number.isFinite(raw[name])
      ? raw[name]
      : null;

  const title = plainLine(text("title")).slice(0, 150);
  const employer = plainLine(text("companyName")).slice(0, 100);
  const sourceId = text("guid");
  const applyUrl = text("applicationLink");
  if (!title || !employer || notAJob.test(title)) return null;
  // The address becomes a link on our pages, so it must lead to the source.
  for (const address of [sourceId, applyUrl])
    if (!URL.canParse(address) || new URL(address).origin !== ADDRESS)
      return null;

  const payPeriod = find(periods, raw.salaryPeriod);
  const currency = CURRENCIES.find((code) => code === raw.currency);
  const low = number("minSalary");
  const high = number("maxSalary") ?? low;
  if (!payPeriod || !currency || !low || !high) return null;
  const [least, most] = likely[payPeriod] as [number, number];
  const unit = smallUnits(currency);
  const [payMin, payMax] = [Math.round(low * unit), Math.round(high * unit)];
  if (low < least || high < low || high > most || payMax > 2e9) return null;

  const level = words(raw.seniority)
    .map((name) => find(levels, name))
    .find(Boolean);
  const type = text("employmentType");
  const known = find(hours, type) ?? find(contracts, type);
  if (!level || !known) return null;

  const named = words(raw.locationRestrictions);
  const codes = [...new Set(named.map(countryCode))];
  // Naming fewer countries than the job does would be wrong too.
  if (codes.includes(null)) return null;
  // A job "anywhere" that wants some time zones only is not worldwide.
  const zones = Array.isArray(raw.timezoneRestrictions)
    ? raw.timezoneRestrictions.length
    : 0;
  if (codes.length === 0 && zones > 0 && zones < 24) return null;

  const published = number("pubDate");
  const expiry = number("expiryDate");
  if (!published || !expiry) return null;
  const publishedAt = new Date(Math.min(published * 1000, now.getTime()));
  // Our last day ends at midnight, and must not be later than theirs.
  const closesOn = dayIn("UTC", new Date(expiry * 1000 - 86_400_000));
  if (closesOn < dayIn("UTC", now)) return null;

  const id = createHash("sha256").update(sourceId).digest("hex").slice(0, 8);
  const description = plainText(text("description"));
  if (!description) return null;
  return {
    source: NAME,
    sourceId,
    applyUrl,
    employer,
    description,
    slug: `${slugify(title).slice(0, 60) || "job"}-${id}`,
    status: "open",
    title,
    summary: plainLine(text("excerpt")).slice(0, 500),
    kind: guessKind(
      title,
      words(raw.categories).join(" "),
      words(raw.parentCategories).join(" "),
    ),
    // The source gives one or the other. We do not guess what it leaves out.
    hours: find(hours, type) ?? null,
    contract: find(contracts, type) ?? null,
    level,
    payMin,
    payMax,
    currency,
    payPeriod,
    workplace: codes.length ? "remote" : "remote_worldwide",
    remoteCountries: (codes as string[]).sort(),
    closesOn,
    timeZone: "UTC",
    publishedAt,
  };
}

export type Ask = (address: string) => Promise<Response>;

const usual: Ask = (address) =>
  fetch(address, { signal: AbortSignal.timeout(20_000) });

/** The source. `ask` and `pause` are changed only by tests. */
export function himalayas(ask: Ask = usual, pause = 1000) {
  const get = async (path: string) => {
    // One question a second is well inside what they allow.
    await new Promise((done) => setTimeout(done, pause));
    return ask(`${ADDRESS}${path}`);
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
    name: NAME,
    /** All jobs open to the whole world, then the newest of every kind. */
    async *pages(): AsyncGenerator<unknown[]> {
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
    /** The job as it is now, or null when it has closed. */
    async check(sourceId: string): Promise<unknown> {
      const { pathname } = new URL(sourceId);
      const response = await get(`/jobs/api${pathname}`);
      if (response.status === 404 || response.status === 410) return null;
      if (!response.ok)
        throw new Error(`Himalayas answered ${response.status} to a check`);
      return ((await response.json()) as { job?: unknown }).job ?? null;
    },
  };
}

export type Source = ReturnType<typeof himalayas>;
