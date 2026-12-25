/**
 * The private link of an application. It is worked out from the id and the
 * site's secret, so every email can include it and none of it is stored. A
 * stolen copy of the database does not contain a single link.
 */
import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import { isId } from "@/company/errors";
import { siteSecret, siteUrl } from "@/lib/settings";

function sign(id: string) {
  const key = hkdfSync("sha256", siteSecret(), "", "plainrole application", 32);
  return createHmac("sha256", Buffer.from(key)).update(id).digest("base64url");
}

export const linkCode = (id: string) => `${id}.${sign(id)}`;

export const applicationLink = (id: string) =>
  `${siteUrl()}/application/${linkCode(id)}`;

/** The id inside a link, or null when we did not make the link. */
export function readLink(code: string): string | null {
  const [id = "", given = "", ...rest] = code.split(".");
  if (!isId(id) || rest.length > 0) return null;
  const right = Buffer.from(sign(id));
  const found = Buffer.from(given);
  return found.length === right.length && timingSafeEqual(found, right)
    ? id
    : null;
}
