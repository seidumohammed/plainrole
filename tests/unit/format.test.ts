import { describe, expect, it } from "vitest";
import {
  closingSoon,
  dayIn,
  formatDate,
  formatPay,
  formatPlace,
  readPage,
} from "@/lib/format";

describe("pay", () => {
  const pay = (
    payMin: number,
    payMax: number,
    currency: string,
    payPeriod: "hour" | "month" | "year",
  ) => formatPay({ payMin, payMax, currency, payPeriod });

  it("shows a yearly range without pence", () => {
    expect(pay(3_800_000, 4_400_000, "GBP", "year")).toBe(
      "£38,000 to £44,000 a year",
    );
  });

  it("shows pence on both ends when either end has them", () => {
    expect(pay(1300, 1425, "GBP", "hour")).toBe("£13.00 to £14.25 an hour");
  });

  it("shows one amount when there is no range", () => {
    expect(pay(1300, 1300, "GBP", "hour")).toBe("£13 an hour");
  });

  it("handles a currency that has no small unit", () => {
    expect(pay(300_000, 350_000, "JPY", "month")).toBe(
      "JP¥300,000 to JP¥350,000 a month",
    );
  });

  it("does not mix up the dollars of different countries", () => {
    const shown = ["USD", "CAD", "AUD"].map((c) => pay(100, 100, c, "hour"));
    expect(new Set(shown).size).toBe(3);
  });
});

describe("place", () => {
  it.each([
    ["on_site", "Leeds", "Leeds, United Kingdom (on site)"],
    ["hybrid", "Leeds", "Leeds, United Kingdom (hybrid)"],
    ["remote_worldwide", null, "Remote, worldwide"],
  ] as const)("describes %s work", (workplace, city, expected) => {
    const country = city && "GB";
    expect(formatPlace({ workplace, city, country, remoteCountries: [] })).toBe(
      expected,
    );
  });

  it.each([
    [["GH"], "Remote, in Ghana"],
    [["NG", "GH", "KE"], "Remote, in Ghana, Kenya and Nigeria"],
    [["NG", "GH", "KE", "ZA"], "Remote, in 4 countries"],
  ])("names the countries of a remote job: %j", (remoteCountries, expected) => {
    const place = { workplace: "remote", city: null, country: null } as const;
    expect(formatPlace({ ...place, remoteCountries })).toBe(expected);
  });
});

describe("dates", () => {
  it("does not move a date by a day", () => {
    expect(formatDate("2027-01-14")).toBe("14 January 2027");
  });

  it("knows that it is already tomorrow in Sydney", () => {
    const evening = new Date("2027-01-13T15:00:00Z");
    expect(dayIn("Europe/London", evening)).toBe("2027-01-13");
    expect(dayIn("Australia/Sydney", evening)).toBe("2027-01-14");
  });

  it("judges closing days where the job is", () => {
    const evening = new Date("2027-01-13T15:00:00Z");
    expect(closingSoon("2027-01-14", "Europe/London", evening)).toBe(
      "Closes tomorrow",
    );
    expect(closingSoon("2027-01-14", "Australia/Sydney", evening)).toBe(
      "Closes today",
    );
    expect(closingSoon("2027-01-16", "Europe/London", evening)).toBeNull();
  });

  it("is right on the day the clocks change", () => {
    const before = new Date("2027-03-27T22:00:00Z");
    expect(closingSoon("2027-03-28", "Europe/London", before)).toBe(
      "Closes tomorrow",
    );
  });
});

describe("page numbers", () => {
  it.each([
    [undefined, 1],
    ["1", 1],
    ["12", 12],
    ["0", null],
    ["-1", null],
    ["2.5", null],
    ["1e3", null],
    ["abc", null],
    ["", null],
    ["999999999", null],
    [["1", "2"], null],
  ])("reads %j as %j", (value, expected) => {
    expect(readPage(value)).toBe(expected);
  });
});
