import type { Job } from "@/db/schema";

const LOCALE = "en-GB";

export const perPeriod = { hour: "an hour", month: "a month", year: "a year" };
export const hoursLabel = { full_time: "Full time", part_time: "Part time" };
export const contractLabel = {
  permanent: "Permanent",
  fixed_term: "Fixed term",
  temporary: "Temporary",
  contractor: "Freelance or contractor",
  internship: "Internship",
};
export const workplaceLabel = {
  on_site: "On site",
  hybrid: "Hybrid",
  remote: "Remote, in some countries",
  remote_worldwide: "Remote, worldwide",
};
export const levelLabel = {
  entry: "Entry level",
  mid: "Some experience",
  senior: "Senior",
  lead: "Team lead",
};

/** How many small units make one: 100 for pounds, 1 for yen. */
export function smallUnits(currency: string): number {
  const { maximumFractionDigits } = new Intl.NumberFormat(LOCALE, {
    style: "currency",
    currency,
  }).resolvedOptions();
  return 10 ** (maximumFractionDigits ?? 2);
}

/** "£38,000 to £44,000 a year", from amounts in the smallest unit. */
export function formatPay(
  job: Pick<Job, "payMin" | "payMax" | "currency" | "payPeriod">,
): string {
  const { payMin, payMax, currency, payPeriod } = job;
  if (!payMin || !payMax || !currency || !payPeriod) return "Not given";
  const unit = smallUnits(currency);
  const digits = Math.log10(unit);
  // Show pence on both ends or on neither, so the range is easy to compare.
  const whole = payMin % unit === 0 && payMax % unit === 0;
  const money = new Intl.NumberFormat(LOCALE, {
    style: "currency",
    currency,
    minimumFractionDigits: whole ? 0 : digits,
    maximumFractionDigits: whole ? 0 : digits,
  });
  const low = money.format(payMin / unit);
  const range =
    payMin === payMax ? low : `${low} to ${money.format(payMax / unit)}`;
  return `${range} ${perPeriod[payPeriod]}`;
}

const regions = new Intl.DisplayNames(LOCALE, { type: "region" });
export const countryName = (code: string) => regions.of(code) ?? code;

const inList = new Intl.ListFormat(LOCALE, { type: "conjunction" });
/** "Ghana, Kenya and Nigeria", in the order of the alphabet. */
export const countryList = (codes: string[]) =>
  inList.format(
    codes.map(countryName).sort((a, b) => a.localeCompare(b, LOCALE)),
  );

export function formatPlace(
  job: Pick<Job, "workplace" | "city" | "country" | "remoteCountries">,
): string {
  const { workplace, city, country, remoteCountries } = job;
  if (workplace === "remote_worldwide") return "Remote, worldwide";
  if (workplace === "remote" && remoteCountries.length)
    return remoteCountries.length > 3
      ? `Remote, in ${remoteCountries.length} countries`
      : `Remote, in ${countryList(remoteCountries)}`;
  if (!workplace || !country) return "Not given";
  // Only a draft can be without a city.
  const place = city
    ? `${city}, ${countryName(country)}`
    : countryName(country);
  return `${place} (${workplace === "hybrid" ? "hybrid" : "on site"})`;
}

/** Formats a calendar date such as "2027-01-14" without moving it by a day. */
export function formatDate(day: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}

/** The calendar date in a time zone at a given moment, as "2027-01-14". */
export function dayIn(timeZone: string, moment: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(moment);
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** "14 January 2027, 09:05 UTC", for records of who did what. */
export const formatMoment = (moment: Date): string =>
  `${formatDate(dayIn("UTC", moment))}, ${moment.toISOString().slice(11, 16)} UTC`;

/** "Tuesday 5 January 2027 at 10:00, Accra time (GMT)", for an interview. */
export function formatTime(moment: Date, timeZone: string): string {
  const show = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(LOCALE, { timeZone, ...options });
  const day = show({
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(moment);
  const time = show({ hour: "2-digit", minute: "2-digit" }).format(moment);
  if (timeZone === "UTC") return `${day} at ${time} UTC`;
  const offset = show({ timeZoneName: "shortOffset" })
    .formatToParts(moment)
    .find(({ type }) => type === "timeZoneName")
    // Some systems write "GMT+0" and others "GMT".
    ?.value.replace(/^GMT[+-]0$/, "GMT");
  const city = timeZone.split("/").at(-1)!.replaceAll("_", " ");
  return `${day} at ${time}, ${city} time (${offset})`;
}

/**
 * "Closes today" or "Closes tomorrow", judged where the job is. Use it only on
 * pages made fresh for each visit, because a stored page would keep old words.
 */
export function closingSoon(
  closesOn: string,
  timeZone: string,
  now: Date,
): string | null {
  const today = Date.parse(dayIn(timeZone, now));
  const days = Math.round((Date.parse(closesOn) - today) / 86_400_000);
  if (days === 0) return "Closes today";
  if (days === 1) return "Closes tomorrow";
  return null;
}

/** Reads ?page= from the address. Null means it is not a page number. */
export function readPage(value: string | string[] | undefined): number | null {
  if (value === undefined) return 1;
  if (typeof value !== "string" || !/^[1-9]\d{0,4}$/.test(value)) return null;
  return Number(value);
}

export function postedLabel(days: number | null): string {
  if (!days) return "Any time";
  return days === 1 ? "Last 24 hours" : `Last ${days} days`;
}
