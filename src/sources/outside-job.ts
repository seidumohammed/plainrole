/** What every job from another site must pass before we show it. */
import { createHash } from "node:crypto";
import type { Contract, Hours, jobs, Level, PayPeriod } from "@/db/schema";
import { guessKind, isAiTraining } from "@/lib/categories";
import { dayIn, smallUnits } from "@/lib/format";
import { CURRENCIES, countryCode } from "@/lib/places";
import { slugify } from "@/lib/slug";
import type { SourceName } from "./names";
import { plainLine, plainText } from "./plain-text";

export type OutsideJob = Omit<
  typeof jobs.$inferInsert,
  "sourceId" | "companyId"
> & { sourceId: string };

export type Source = {
  name: SourceName;
  /** The most jobs we keep from it, if fewer than usual. */
  most?: number;
  /** The jobs as the site gives them, a page at a time. */
  pages: () => AsyncGenerator<unknown[]>;
  /** One of those jobs in our own form, or null when we cannot show it. */
  read: (raw: unknown, now: Date) => OutsideJob | null;
  /** How many jobs one question to `check` may name. */
  checkSize: number;
  /**
   * Asks about jobs that were on no page. Each answer is "open", "closed" or
   * the job as it is now. A job without an answer stays unconfirmed.
   */
  check: (
    sourceIds: string[],
  ) => Promise<Map<string, "open" | "closed" | { job: unknown }>>;
};

export type Ask = (address: string) => Promise<Response>;

export const usualAsk: Ask = (address) =>
  fetch(address, { signal: AbortSignal.timeout(20_000) });

/** Pay outside these limits is a typing mistake, such as "45" for a year. */
const likely: Partial<Record<PayPeriod, [number, number]>> = {
  hour: [1, 2000],
  month: [50, 5e6],
  year: [1000, 5e7],
};

/** Offers to start a business, and calls to join a list, are not jobs. */
const notAJob =
  /^(start|launch|build)? ?your own\b|refer a friend|referral program|talent (pool|community|network)/i;

export type Facts = {
  source: SourceName;
  sourceId: string;
  /** The page of the job on the other site. */
  link: string;
  /** The only site that `link` may lead to. */
  origin: string;
  title: string;
  employer: string;
  excerpt: string;
  /** May contain HTML. It is turned into plain text here. */
  description: string;
  /** The site's own words for the kind of work, the narrowest first. */
  categories: string[];
  /** Our own kind of work, when the site leaves no doubt. */
  kind?: string;
  payMin: number | null;
  payMax: number | null;
  currency: unknown;
  payPeriod: PayPeriod | undefined;
  /** Null for a site that never gives one. */
  level: Level | null | undefined;
  hours: Hours | undefined;
  contract: Contract | undefined;
  /** For work on site. */
  place?: { city: string; country: string };
  /** For remote work: names. An empty list means people in any country. */
  countries?: string[];
  published: Date;
  expires: Date;
};

/** Null when a fact is missing or unclear. We never guess one. */
export function makeJob(facts: Facts, now: Date): OutsideJob | null {
  const { source, sourceId, link, payPeriod, level, contract, place } = facts;
  const title = plainLine(facts.title).slice(0, 150);
  const employer = plainLine(facts.employer).slice(0, 100);
  if (!sourceId || !title || !employer || notAJob.test(title)) return null;
  // Platforms sometimes label a job wrongly. The employer wrote the title.
  const saysPart = /\bpart[- ]?time\b/i.test(title);
  const saysFull = /\bfull[- ]?time\b/i.test(title);
  const hours =
    saysPart === saysFull
      ? facts.hours
      : saysPart
        ? ("part_time" as const)
        : ("full_time" as const);
  // The address becomes a link on our pages, so it must lead to the source.
  if (!URL.canParse(link) || new URL(link).origin !== facts.origin) return null;

  const currency = CURRENCIES.find((code) => code === facts.currency);
  const low = facts.payMin;
  const high = facts.payMax ?? low;
  const limits = payPeriod && likely[payPeriod];
  if (!limits || !currency || !low || !high) return null;
  const unit = smallUnits(currency);
  const [payMin, payMax] = [Math.round(low * unit), Math.round(high * unit)];
  if (low < limits[0] || high < low || high > limits[1] || payMax > 2e9)
    return null;
  if (level === undefined || (!hours && !contract)) return null;

  // Exactly one of the two, or the site told us nothing about the place.
  if (!place === !facts.countries) return null;
  const codes = [...new Set((facts.countries ?? []).map(countryCode))];
  // Naming fewer countries than the job does would be wrong too.
  if (codes.includes(null)) return null;

  if (![facts.published, facts.expires].every((date) => date.getTime() > 0))
    return null;
  // Our last day ends at midnight, and must not be later than theirs.
  const closesOn = dayIn("UTC", new Date(facts.expires.getTime() - 86_399_000));
  if (closesOn < dayIn("UTC", now)) return null;

  const description = plainText(facts.description);
  if (!description) return null;
  const id = createHash("sha256")
    .update(source === "himalayas" ? sourceId : `${source} ${sourceId}`)
    .digest("hex")
    .slice(0, 8);
  return {
    source,
    sourceId,
    applyUrl: link,
    employer,
    description,
    slug: `${slugify(title).slice(0, 60) || "job"}-${id}`,
    status: "open",
    title,
    summary: plainLine(facts.excerpt).slice(0, 500),
    kind: isAiTraining({ title, employer, description, hours, contract })
      ? "ai_training"
      : (facts.kind ??
        guessKind(title, facts.categories[0] ?? "", facts.categories[1] ?? "")),
    // The source gives one or the other. We do not guess what it leaves out.
    hours: hours ?? null,
    contract: contract ?? null,
    level,
    payMin,
    payMax,
    currency,
    payPeriod,
    workplace: place ? "on_site" : codes.length ? "remote" : "remote_worldwide",
    city: place ? plainLine(place.city).slice(0, 60) : null,
    country: place?.country ?? null,
    remoteCountries: (codes as string[]).sort(),
    closesOn,
    timeZone: "UTC",
    publishedAt: new Date(Math.min(facts.published.getTime(), now.getTime())),
  };
}

/** Reads a value of unknown shape without ever failing. */
export function reader(from: unknown) {
  const raw = (typeof from === "object" && from !== null ? from : {}) as Record<
    string,
    unknown
  >;
  return {
    raw,
    text: (name: string) => (typeof raw[name] === "string" ? raw[name] : ""),
    number: (name: string) =>
      typeof raw[name] === "number" && Number.isFinite(raw[name])
        ? raw[name]
        : null,
    list: (name: string): string[] =>
      Array.isArray(raw[name])
        ? raw[name].filter((item): item is string => typeof item === "string")
        : [],
  };
}

export const find = <T>(table: Record<string, T>, key: unknown) =>
  typeof key === "string" && Object.hasOwn(table, key) ? table[key] : undefined;
