import type { Job } from "@/db/schema";
import { findKind, isCategory, kindsOf, type Category } from "./categories";

/** Everything a visitor can ask of the job list. It lives in the address. */
export type Filters = {
  words: string;
  country: string | null;
  city: string | null;
  work: (typeof WORKPLACES)[number][];
  category: Category | null;
  /** Kinds within the category. None means all of them. */
  kinds: string[];
  hours: Job["hours"][];
  contract: (typeof CONTRACTS)[number][];
  level: (typeof LEVELS)[number][];
  /** Currency and period together, because pay is never converted. */
  pay: { currency: string; period: NonNullable<Job["payPeriod"]> } | null;
  payMin: number | null;
  postedDays: number | null;
  sort: "best" | "newest" | "closing";
};

export const HOURS = ["full_time", "part_time"] as const;
export const CONTRACTS = [
  "permanent",
  "fixed_term",
  "temporary",
  "contractor",
  "internship",
] as const;
export const WORKPLACES = [
  "on_site",
  "hybrid",
  "remote",
  "remote_worldwide",
] as const;
export const LEVELS = ["entry", "mid", "senior", "lead"] as const;
export const PERIODS = ["hour", "month", "year"] as const;
export const POSTED = [1, 7, 14] as const;
const SORTS = ["best", "newest", "closing"] as const;

type Values = Record<string, string | string[] | undefined>;

const all = (value: string | string[] | undefined) =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];
const known = <T extends string>(
  value: string | string[] | undefined,
  allowed: readonly T[],
) => allowed.filter((option) => all(value).includes(option));

/**
 * Reads the address. Anyone can type anything there, so whatever is not
 * understood is ignored instead of causing an error.
 */
export function readFilters(values: Values): Filters {
  const words = (all(values.q)[0] ?? "")
    .replace(/[\p{C}\s]+/gu, " ")
    .trim()
    .slice(0, 100)
    .trim();
  const place = /^([A-Z]{2})(?::([\p{L}\p{M}' .-]{1,60}))?$/u.exec(
    all(values.place)[0] ?? "",
  );
  const pay = /^([A-Z]{3})-(hour|month|year)$/.exec(all(values.pay)[0] ?? "");
  const from = all(values.from)[0] ?? "";
  const posted = Number(all(values.posted)[0]);
  const sort = known(values.sort, SORTS)[0];
  const given = all(values.category)[0] ?? "";
  // A link can name only a kind. Its category follows from it.
  const category = isCategory(given)
    ? given
    : (findKind(all(values.kind)[0] ?? "")?.category ?? null);
  // "remote=1" is in links from before remote jobs were split in two.
  const work = all(values.remote).includes("1")
    ? [...all(values.work), "remote", "remote_worldwide"]
    : values.work;
  return {
    words,
    country: place?.[1] ?? null,
    city: place?.[2] ?? null,
    work: known(work, WORKPLACES),
    category,
    kinds: category
      ? known(
          values.kind,
          kindsOf(category).map(({ value }) => value),
        )
      : [],
    hours: known(values.hours, HOURS),
    contract: known(values.contract, CONTRACTS),
    level: known(values.level, LEVELS),
    pay: pay
      ? { currency: pay[1]!, period: pay[2] as (typeof PERIODS)[number] }
      : null,
    // An amount means nothing without a currency.
    payMin: pay && /^[1-9]\d{0,6}$/.test(from) ? Number(from) : null,
    postedDays: POSTED.find((days) => days === posted) ?? null,
    // "Best match" needs words to match.
    sort: sort === "best" || !sort ? (words ? "best" : "newest") : sort,
  };
}

/** One address for one search, however the visitor arrived at it. */
export function jobsAddress(filters: Filters, page = 1): string {
  const query = new URLSearchParams();
  if (filters.words) query.set("q", filters.words);
  if (filters.country)
    query.set(
      "place",
      filters.city ? `${filters.country}:${filters.city}` : filters.country,
    );
  if (filters.category) query.set("category", filters.category);
  for (const value of filters.kinds) query.append("kind", value);
  for (const value of filters.work) query.append("work", value);
  for (const value of filters.hours) query.append("hours", value!);
  for (const value of filters.contract) query.append("contract", value);
  for (const value of filters.level) query.append("level", value);
  if (filters.pay) {
    query.set("pay", `${filters.pay.currency}-${filters.pay.period}`);
    if (filters.payMin) query.set("from", String(filters.payMin));
  }
  if (filters.postedDays) query.set("posted", String(filters.postedDays));
  if (filters.sort !== (filters.words ? "best" : "newest"))
    query.set("sort", filters.sort);
  if (page > 1) query.set("page", String(page));
  const text = query.toString();
  return text ? `/jobs?${text}` : "/jobs";
}

/** The parts of a search that can be removed one at a time. */
export const PARTS = [
  "words",
  "place",
  "category",
  "work",
  "hours",
  "contract",
  "level",
  "pay",
  "posted",
] as const;
export type Part = (typeof PARTS)[number];

const empty: Record<Part, Partial<Filters>> = {
  words: { words: "", sort: "newest" },
  place: { country: null, city: null },
  category: { category: null, kinds: [] },
  work: { work: [] },
  hours: { hours: [] },
  contract: { contract: [] },
  level: { level: [] },
  pay: { pay: null, payMin: null },
  posted: { postedDays: null },
};

export const without = (filters: Filters, part: Part): Filters => ({
  ...filters,
  ...empty[part],
});

export function usedParts(filters: Filters): Part[] {
  return PARTS.filter(
    (part) => jobsAddress(without(filters, part)) !== jobsAddress(filters),
  );
}
