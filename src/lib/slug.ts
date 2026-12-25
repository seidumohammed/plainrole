import { randomBytes } from "node:crypto";

/** "Café & Bar" becomes "cafe-bar", for use in an address. */
export const slugify = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/**
 * An address nobody has asked for yet. That matters because the site stores
 * its answers, and "not found" for a guessed address would be stored too.
 */
export const uniqueSlug = (...parts: string[]) =>
  [...parts.map(slugify), randomBytes(3).toString("hex")]
    .filter(Boolean)
    .join("-");
