import { describe, expect, it } from "vitest";
import {
  categories,
  findKind,
  guessKind,
  kindOptions,
  kindsOf,
} from "@/lib/categories";
import { countryCode } from "@/lib/places";
import { readHimalayas } from "@/sources/himalayas";
import { plainText } from "@/sources/plain-text";
import { outside } from "../himalayas";

const now = new Date();
const read = (changes: Record<string, unknown> = {}) =>
  readHimalayas(outside("one", changes), now);

describe("a job from another site", () => {
  it("is put in our own form", () => {
    expect(read()).toMatchObject({
      employer: "Tarn & Fell",
      summary: "Design a booking app & more",
      kind: "product_design",
      hours: "full_time",
      contract: null,
      level: "mid",
      payMin: 4550,
      payMax: 6000,
      payPeriod: "hour",
      workplace: "remote_worldwide",
      remoteCountries: [],
      applyUrl: "https://himalayas.app/companies/tarn/jobs/one?utm_source=api",
      description: "## The work\n- Draw screens\nGood pay",
    });
  });

  it("is remote in the countries it names", () => {
    expect(
      read({ locationRestrictions: ["Kenya", "Ghana", "Ghana"] }),
    ).toMatchObject({ workplace: "remote", remoteCountries: ["GH", "KE"] });
  });

  it("says nothing about hours when the source does not", () => {
    expect(read({ employmentType: "Contractor" })).toMatchObject({
      hours: null,
      contract: "contractor",
    });
  });

  it("never stays longer than the source allows", () => {
    const expiry = new Date("2099-05-10T15:00:00Z").getTime() / 1000;
    expect(read({ expiryDate: expiry })!.closesOn).toBe("2099-05-09");
  });

  it.each([
    ["no pay", { minSalary: null }],
    ["pay for a year that is pay for an hour", { salaryPeriod: "annual" }],
    ["pay upside down", { maxSalary: 20 }],
    ["pay for a week, which we do not show", { salaryPeriod: "weekly" }],
    ["an unknown currency", { currency: "ZZZ" }],
    ["an unknown country", { locationRestrictions: ["Ghana", "Narnia"] }],
    ["worldwide, but only one time zone", { timezoneRestrictions: [1, 2] }],
    ["already closed", { expiryDate: now.getTime() / 1000 - 60 }],
    ["an unknown type", { employmentType: "Volunteer" }],
    ["no level", { seniority: [] }],
    ["not a job", { title: "Start your own lead desk: monthly allowance" }],
    ["a link to somewhere else", { applicationLink: "https://evil.example/" }],
    ["a link that runs code", { applicationLink: "javascript:alert(1)" }],
    ["a look-alike", { guid: "https://himalayas.app.evil.example/x" }],
    ["no text", { description: "<p></p>" }],
  ])("is left out: %s", (_, changes) => {
    expect(read(changes)).toBeNull();
  });

  it("survives any other shape", () => {
    for (const odd of [null, 1, "x", [], {}, { title: {}, seniority: "x" }])
      expect(readHimalayas(odd, now)).toBeNull();
  });
});

describe("plain text", () => {
  it.each([
    ["<p>One<br>Two</p>", "One\nTwo"],
    ["<p><strong>Pay:</strong></p><p>Good</p>", "## Pay\nGood"],
    ["<ul><li><p>A</p></li><li></li><li>B</li></ul>", "- A\n- B"],
    ["<div>a&nbsp;b &#8217;&#x27; &rsquo; &lt;b&gt;</div>", "a b ’' ’ <b>"],
    ["<script>alert(1)</script>ok<style>x{}</style>", "ok"],
    ["<script>never closed", ""],
    ["a\u0000b &#0; &#xD800; &#99999999;", "a b"],
    ["<p>\n  • point\n</p>", "- point"],
  ])("%j", (html, expected) => {
    expect(plainText(html)).toBe(expected);
  });

  it("has a limit, and is quick with hostile text", () => {
    expect(plainText("<p>word</p>".repeat(20_000)).length).toBeLessThan(20_001);
    const start = performance.now();
    for (const part of ["<", "<p><b>", "<script", "&#", "<li ", "<p "])
      plainText(part.repeat(100_000));
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

describe("kinds of work", () => {
  it.each([
    ["Senior Backend Engineer", "software"],
    ["Front-end Developer", "web"],
    ["iOS Engineer", "mobile"],
    ["Site Reliability Engineer", "cloud"],
    ["AI Engineer (LLM Applications)", "machine_learning"],
    ["Data Analyst", "data_analysis"],
    ["Hindi AI Evaluation Specialist", "ai_training"],
    ["Product Manager, Data Platform", "product_management"],
    ["Account Executive (AI for Industrial Safety)", "account_management"],
    ["Business Developer", "partnerships"],
    ["Payroll Accountant", "accounting"],
    ["Registered Nurse", "nursing"],
    ["Cardiologist", "doctors"],
    ["Paralegal", "law"],
    ["Virtual Assistant", "administration"],
    ["Head Chef", "hospitality"],
    ["Zorblax", "other"],
  ])("%s is %s", (title, kind) => {
    expect(guessKind(title)).toBe(kind);
  });

  it("uses the hints when the title says nothing", () => {
    expect(guessKind("Zorblax", "UX-Designer")).toBe("product_design");
  });

  it("has every kind in one category only", () => {
    const all = categories.flatMap(({ value }) => kindsOf(value));
    expect(new Set(all.map(({ value }) => value)).size).toBe(all.length);
    expect(kindOptions).toHaveLength(all.length);
    expect(findKind("web")).toMatchObject({ category: "technology" });
    expect(findKind("toString")).toBeUndefined();
  });
});

it.each([
  ["Ghana", "GH"],
  ["gh", "GH"],
  ["Türkiye", "TR"],
  ["Côte d'Ivoire", "CI"],
  ["Saint Lucia", "LC"],
  ["Congo, The Democratic Republic of the", "CD"],
  ["Holy See (Vatican City State)", "VA"],
  ["Sint Maarten (Dutch part)", "SX"],
  ["Falkland Islands (Malvinas)", "FK"],
  ["Bonaire, Sint Eustatius and Saba", "BQ"],
  ["Saint Vincent and the Grenadines", "VC"],
  ["South Georgia and the South Sandwich Islands", "GS"],
  ["Heard Island and McDonald Islands", "HM"],
  ["Kosovo", "XK"],
  ["Narnia", null],
  ["", null],
])("the country %j is %j", (name, code) => {
  expect(countryCode(name)).toBe(code);
});
