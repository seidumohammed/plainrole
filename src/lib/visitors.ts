/**
 * Limits for each visitor. They are kept in memory, so no list of addresses is
 * stored. A restart empties them, and a second server would count for itself.
 */
type Count = { total: number; until: number };

const store = globalThis as { plainroleVisitors?: Map<string, Count> };
const counts = (store.plainroleVisitors ??= new Map<string, Count>());

export function visitorAddress(headers: Headers) {
  const name = process.env.VISITOR_ADDRESS_HEADER ?? "x-forwarded-for";
  const address = (headers.get(name) ?? "").split(",")[0]!.trim();
  // One home usually has a whole block of the new, long addresses.
  return address.includes(":")
    ? address.split(":").slice(0, 4).join(":")
    : address;
}

/** Counts one more, and says whether that is over the limit. */
export function tooManyFor(key: string, most: number, milliseconds: number) {
  const now = Date.now();
  if (counts.size > 10_000)
    for (const [old, { until }] of counts) if (until <= now) counts.delete(old);
  const found = counts.get(key);
  if (!found || found.until <= now) {
    counts.set(key, { total: 1, until: now + milliseconds });
    return false;
  }
  found.total += 1;
  return found.total > most;
}

export const tooMany = (
  what: string,
  headers: Headers,
  most: number,
  milliseconds: number,
) => tooManyFor(`${what} ${visitorAddress(headers)}`, most, milliseconds);
