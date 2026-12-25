/** Settings of this copy of the site, from its environment. */

/** Closed unless switched on, so the live site stays closed until launch. */
export const areaIsOpen = () => process.env.COMPANY_AREA === "on";

/** Whether people can apply. It needs the company area, storage and a scanner. */
export const applicationsAreOpen = () =>
  areaIsOpen() && process.env.APPLICATIONS === "on";

/** Whether real jobs from another site are shown beside our own. */
export const outsideJobsAreOn = () => process.env.OUTSIDE_JOBS === "himalayas";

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
