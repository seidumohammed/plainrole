import { describe, expect, it } from "vitest";
import { jobsAddress, readFilters, usedParts, without } from "@/lib/filters";

const nothing = readFilters({});

describe("reading the address", () => {
  it("understands a full search", () => {
    expect(
      readFilters({
        q: "  head   chef ",
        place: "GB:Leeds",
        category: "technology",
        kind: ["web", "mobile", "nursing"],
        work: ["remote_worldwide", "remote"],
        hours: ["part_time", "full_time"],
        contract: "permanent",
        level: "lead",
        pay: "GBP-hour",
        from: "15",
        posted: "7",
        sort: "closing",
      }),
    ).toEqual({
      words: "head chef",
      country: "GB",
      city: "Leeds",
      category: "technology",
      kinds: ["web", "mobile"],
      work: ["remote", "remote_worldwide"],
      hours: ["full_time", "part_time"],
      contract: ["permanent"],
      level: ["lead"],
      pay: { currency: "GBP", period: "hour" },
      payMin: 15,
      postedDays: 7,
      sort: "closing",
    });
  });

  it.each([
    { hours: "sometimes" },
    { place: "Leeds" },
    { place: "GB:<script>" },
    { pay: "GBP" },
    { from: "20000" },
    { posted: "3" },
    { sort: "best" },
    { remote: "yes" },
    { q: "\u0000 \n " },
    { surprise: "1" },
    { category: "toString" },
    { kind: "constructor" },
    { work: "the moon" },
  ])("ignores what it does not understand: %j", (values) => {
    expect(readFilters(values)).toEqual(nothing);
  });

  it.each(["-5", "0", "1.5", "99999999", "abc"])(
    "ignores the amount %j but keeps the currency",
    (from) => {
      const filters = readFilters({ pay: "GBP-year", from });
      expect(filters.payMin).toBeNull();
      expect(filters.pay?.currency).toBe("GBP");
    },
  );

  it("limits the length of the words", () => {
    expect(readFilters({ q: "a".repeat(5000) }).words).toHaveLength(100);
  });

  it("keeps cities with accents and punctuation", () => {
    for (const city of ["München", "St. John's", "Aix-en-Provence"])
      expect(readFilters({ place: `DE:${city}` }).city).toBe(city);
  });
});

describe("kinds of work", () => {
  it("finds the category of a kind that stands alone", () => {
    expect(readFilters({ kind: "nursing" })).toMatchObject({
      category: "health",
      kinds: ["nursing"],
    });
  });

  it("drops the kinds of the last category when another is chosen", () => {
    expect(readFilters({ category: "sales", kind: "web" }).kinds).toEqual([]);
  });

  it("still understands links from before remote was split", () => {
    expect(jobsAddress(readFilters({ remote: "1" }))).toBe(
      "/jobs?work=remote&work=remote_worldwide",
    );
  });
});

describe("writing the address", () => {
  it("is the same however the visitor got there", () => {
    const one = readFilters({ level: ["lead", "entry"], q: "chef" });
    const two = readFilters({ q: "chef ", level: ["entry", "lead"], from: "" });
    expect(jobsAddress(one)).toBe(jobsAddress(two));
    expect(jobsAddress(one)).toBe("/jobs?q=chef&level=entry&level=lead");
  });

  it("leaves out what is not in use", () => {
    expect(jobsAddress(nothing)).toBe("/jobs");
    expect(jobsAddress(nothing, 2)).toBe("/jobs?page=2");
  });

  it("can be read back without losing anything", () => {
    const filters = readFilters({
      q: 'c++ & "node.js" 100%',
      place: "CA:Montréal",
      category: "data",
      work: "hybrid",
      pay: "CAD-year",
      from: "50000",
      sort: "newest",
    });
    const query = new URL(jobsAddress(filters), "http://x").searchParams;
    expect(readFilters(Object.fromEntries(query))).toEqual(filters);
  });
});

it("knows which parts are in use, and removes one at a time", () => {
  const filters = readFilters({ q: "chef", place: "GB", pay: "GBP-year" });
  expect(usedParts(filters)).toEqual(["words", "place", "pay"]);
  expect(jobsAddress(without(filters, "words"))).toBe(
    "/jobs?place=GB&pay=GBP-year",
  );
  expect(usedParts(nothing)).toEqual([]);
});
