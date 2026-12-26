import type { Company } from "@/db/schema";
import { isCity, isCountry } from "./places";
import { manyLines, oneLine, readField, type FieldErrors } from "./text";

export type CompanyValues = Omit<
  Company,
  "id" | "slug" | "createdAt" | "standing" | "approvedAt"
>;

const limits = {
  name: 80,
  industry: 60,
  tagline: 140,
  about: 1500,
  teamSize: 40,
} as const;

/** Checks the company form. The public sees every field but the website. */
export function readCompanyForm(form: FormData) {
  const errors: FieldErrors = {};
  const values: CompanyValues = {
    name: oneLine(readField(form, "name")),
    industry: oneLine(readField(form, "industry")),
    tagline: oneLine(readField(form, "tagline")),
    about: manyLines(readField(form, "about")),
    teamSize: oneLine(readField(form, "teamSize")),
    city: oneLine(readField(form, "city")),
    country: oneLine(readField(form, "country")),
    website: null,
  };
  for (const [name, most] of Object.entries(limits)) {
    const length = values[name as keyof typeof limits].length;
    if (length === 0) errors[name] = "This cannot be empty.";
    else if (length > most)
      errors[name] = `Keep this to ${most} characters or fewer.`;
  }
  if (!isCity(values.city))
    errors.city = values.city
      ? "Use letters, spaces, dots, hyphens and apostrophes only."
      : "Enter the city.";
  if (!isCountry(values.country)) errors.country = "Choose a country.";
  const website = oneLine(readField(form, "website"));
  if (website) {
    const full = /^https?:\/\//i.test(website) ? website : `https://${website}`;
    // Shown as a link to an administrator, so it must be an ordinary address.
    if (full.length > 200 || !URL.canParse(full) || !/\.\w/.test(full))
      errors.website = "Write an address such as example.com.";
    else values.website = new URL(full).href;
  }
  return { values, errors };
}
