/** Settings of this copy of the site, from its environment. */
import { isSource, type SourceName } from "@/sources/names";

/** Closed unless switched on, so the live site stays closed until launch. */
export const areaIsOpen = () => process.env.COMPANY_AREA === "on";

/** Whether people can apply. It needs the company area, storage and a scanner. */
export const applicationsAreOpen = () =>
  areaIsOpen() && process.env.APPLICATIONS === "on";

/** Job alerts need email, but not the company area. */
export const alertsAreOpen = () => process.env.ALERTS === "on";

/**
 * The platforms whose jobs are shown beside our own, such as
 * "himalayas,jobicy". A name with a mistake in it stops the start.
 */
export function outsideSources(): SourceName[] {
  const setting = process.env.OUTSIDE_JOBS ?? "off";
  if (setting === "off") return [];
  const names = setting.split(",").map((name) => name.trim());
  const wrong = names.find((name) => !isSource(name));
  if (wrong !== undefined)
    throw new Error(`OUTSIDE_JOBS names an unknown platform: "${wrong}"`);
  return [...new Set(names)] as SourceName[];
}

export const siteUrl = () => process.env.SITE_URL ?? "http://localhost:5690";

export const siteIsLive = () => siteUrl().startsWith("https:");

/** Protects cookies and waiting emails. A live site needs its own. */
export function siteSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (
    !secret ||
    secret.length < 32 ||
    (siteIsLive() && secret.startsWith("only-for"))
  )
    throw new Error("BETTER_AUTH_SECRET needs 32 or more private characters");
  return secret;
}
