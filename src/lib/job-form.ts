import type { Job } from "@/db/schema";
import { findKind } from "./categories";
import { CONTRACTS, HOURS, LEVELS, PERIODS, WORKPLACES } from "./filters";
import { dayIn, smallUnits } from "./format";
import {
  countryCode,
  CURRENCIES,
  isCity,
  isCountry,
  isTimeZone,
} from "./places";
import { manyLines, oneLine, readField, type FieldErrors } from "./text";

/** Everything a person can write about a job. Nothing else is ever saved. */
export type JobValues = Pick<
  Job,
  | "title"
  | "summary"
  | "duties"
  | "needs"
  | "benefits"
  | "hiringSteps"
  | "skills"
  | "questions"
  | "kind"
  | "contract"
  | "level"
  | "payMin"
  | "payMax"
  | "currency"
  | "payPeriod"
  | "workplace"
  | "city"
  | "country"
  | "remoteCountries"
  | "hours"
  | "closesOn"
  | "timeZone"
>;

// PostgreSQL keeps pay in a whole number that cannot go much higher.
const LARGEST_PAY = 2_000_000_000;

/** "38,000" or "13.50" in the smallest unit. Null means it is not an amount. */
export function readAmount(text: string, currency: string): number | null {
  const plain = text.replace(/[,\s]/g, "");
  if (!/^\d{1,10}(\.\d{1,3})?$/.test(plain)) return null;
  const unit = smallUnits(currency);
  const decimals = plain.split(".")[1]?.length ?? 0;
  if (decimals > Math.log10(unit)) return null;
  const amount = Math.round(Number(plain) * unit);
  return amount > 0 && amount <= LARGEST_PAY ? amount : null;
}

/** 1350 in pounds becomes "13.50", to fill a form. */
export function writeAmount(amount: number | null, currency: string | null) {
  if (amount === null || !currency) return "";
  const unit = smallUnits(currency);
  return amount % unit === 0
    ? String(amount / unit)
    : (amount / unit).toFixed(Math.log10(unit));
}

export const isDay = (text: string) =>
  /^20\d\d-\d\d-\d\d$/.test(text) &&
  !Number.isNaN(Date.parse(text)) &&
  new Date(text).toISOString().startsWith(text);

const choice = <T extends string>(text: string, allowed: readonly T[]) =>
  allowed.find((option) => option === text) ?? null;

/**
 * Checks the job form. A draft needs only a title. A job that people can see
 * must be complete.
 */
export function readJobForm(
  form: FormData,
  { complete, now }: { complete: boolean; now: Date },
): { values: JobValues; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const field = (name: string) => oneLine(readField(form, name));
  const need = (name: string, missing: boolean, message: string) => {
    if (complete && missing) errors[name] ??= message;
  };
  const list = (
    name: string,
    separator: RegExp,
    { most, longest }: { most: number; longest: number },
  ) => {
    const items = [
      ...new Set(
        readField(form, name).split(separator).map(oneLine).filter(Boolean),
      ),
    ];
    if (items.length > most) errors[name] = `Use ${most} or fewer.`;
    else if (items.some((item) => item.length > longest))
      errors[name] = `Keep each one to ${longest} characters or fewer.`;
    return items;
  };

  const title = field("title");
  if (!title) errors.title = "Enter a job title.";
  else if (title.length > 100)
    errors.title = "Keep the title to 100 characters or fewer.";

  const summary = manyLines(readField(form, "summary"));
  if (summary.length > 500)
    errors.summary = "Keep the summary to 500 characters or fewer.";
  need("summary", !summary, "Say what the job is in a sentence or two.");

  const lines = { most: 12, longest: 200 };
  const duties = list("duties", /\r?\n/, lines);
  need("duties", !duties.length, "List at least one thing they will do.");
  const needs = list("needs", /\r?\n/, lines);
  need("needs", !needs.length, "List at least one thing they need.");
  const benefits = list("benefits", /\r?\n/, lines);
  const hiringSteps = list("hiringSteps", /\r?\n/, lines);
  need("hiringSteps", !hiringSteps.length, "Say how you will decide.");
  const skills = list("skills", /[,\n]/, { most: 15, longest: 40 });

  const questions = list("questions", /\r?\n/, { most: 5, longest: 200 });

  const currency = choice(field("currency"), CURRENCIES);
  if (!currency) errors.currency = "Choose a currency.";
  const amount = (name: string) => {
    const text = field(name);
    if (!text || !currency) return null;
    const value = readAmount(text, currency);
    if (value === null)
      errors[name] = "Enter an amount above zero, such as 38000 or 13.50.";
    return value;
  };
  const payMin = amount("payMin");
  // One amount is enough when the pay is not a range.
  const payMax = field("payMax") ? amount("payMax") : payMin;
  need("payMin", payMin === null, "Enter the lowest pay.");
  if (payMin === null && payMax !== null)
    errors.payMin ??= "Enter the lowest pay as well.";
  if (payMin && payMax && payMax < payMin)
    errors.payMax = "The highest pay must not be below the lowest.";
  const payPeriod = choice(field("payPeriod"), PERIODS);
  need("payPeriod", !payPeriod, "Choose an hour, a month or a year.");

  const workplace = choice(field("workplace"), WORKPLACES);
  need("workplace", !workplace, "Choose where the work happens.");
  const remote = workplace === "remote" || workplace === "remote_worldwide";
  // A remote job has no city, even if one is left in the form.
  const city = remote ? null : field("city") || null;
  if (city && !isCity(city))
    errors.city = "Use letters, spaces, dots, hyphens and apostrophes only.";
  need("city", !city && !remote, "Enter the city.");
  const country = remote ? null : field("country") || null;
  if (country && !isCountry(country)) errors.country = "Choose a country.";
  need("country", !country && !remote, "Choose a country.");
  const names =
    workplace === "remote"
      ? list("remoteCountries", /[\r\n,]+/, { most: 250, longest: 60 })
      : [];
  const unknown = names.find((name) => !countryCode(name));
  if (unknown)
    errors.remoteCountries ??= `We do not know the country "${unknown}".`;
  const remoteCountries = [
    ...new Set(names.map(countryCode).filter((code) => code !== null)),
  ].sort();
  need(
    "remoteCountries",
    workplace === "remote" && !names.length,
    "Name at least one country, or choose worldwide.",
  );

  const hours = choice(field("hours"), HOURS);
  need("hours", !hours, "Choose full time or part time.");
  const kind = findKind(field("kind")) ? field("kind") : null;
  need("kind", !kind, "Choose the kind of work.");
  const contract = choice(field("contract"), CONTRACTS) ?? "permanent";
  const level = choice(field("level"), LEVELS) ?? "mid";

  const timeZone = field("timeZone");
  if (!isTimeZone(timeZone)) errors.timeZone = "Choose a time zone.";
  const closesOn = field("closesOn") || null;
  if (closesOn && !isDay(closesOn)) errors.closesOn = "Enter a real date.";
  need("closesOn", !closesOn, "Choose the last day to apply.");
  if (complete && closesOn && !errors.closesOn && !errors.timeZone) {
    const today = dayIn(timeZone, now);
    const latest = dayIn(timeZone, new Date(now.getTime() + 180 * 86_400_000));
    if (closesOn < today) errors.closesOn = "Choose today or a later date.";
    else if (closesOn > latest)
      errors.closesOn = "Choose a date in the next 180 days.";
  }

  return {
    values: {
      title,
      summary,
      duties,
      needs,
      benefits,
      hiringSteps,
      skills,
      questions,
      kind,
      contract,
      level,
      payMin,
      payMax,
      currency,
      payPeriod,
      workplace,
      city,
      country,
      remoteCountries,
      hours,
      closesOn,
      timeZone,
    },
    errors,
  };
}
