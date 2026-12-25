import { describe, expect, it } from "vitest";
import { readCompanyForm } from "@/lib/company-form";
import { readAmount, readJobForm, writeAmount } from "@/lib/job-form";
import { slugify, uniqueSlug } from "@/lib/slug";

const now = new Date("2026-06-10T12:00:00Z");
const full = {
  title: "Payroll Accountant",
  summary: "Pay forty people correctly and on time.",
  duties: "Run the payroll\nAnswer questions",
  needs: "Care with numbers",
  benefits: "",
  hiringSteps: "A call\nAn interview",
  skills: "Payroll, Excel",
  questions: "",
  kind: "accounting",
  remoteCountries: "",
  contract: "permanent",
  level: "mid",
  payMin: "38,000",
  payMax: "44000",
  currency: "GBP",
  payPeriod: "year",
  workplace: "on_site",
  city: "Leeds",
  country: "GB",
  hours: "full_time",
  closesOn: "2026-07-01",
  timeZone: "Europe/London",
};
const read = (changes: Record<string, string> = {}, complete = true) => {
  const form = new FormData();
  for (const [name, value] of Object.entries({ ...full, ...changes }))
    form.set(name, value);
  return readJobForm(form, { complete, now });
};
const wrong = (changes: Record<string, string>, complete = true) =>
  Object.keys(read(changes, complete).errors);

describe("the job form", () => {
  it("reads a complete job", () => {
    const { values, errors } = read();
    expect(errors).toEqual({});
    expect(values).toMatchObject({
      payMin: 3_800_000,
      payMax: 4_400_000,
      duties: ["Run the payroll", "Answer questions"],
      benefits: [],
      skills: ["Payroll", "Excel"],
    });
  });

  it("needs only a title for a draft", () => {
    const empty = Object.fromEntries(Object.keys(full).map((key) => [key, ""]));
    const start = { ...empty, currency: "GBP", timeZone: "UTC" };
    expect(wrong({ ...start, title: "Baker" }, false)).toEqual([]);
    expect(wrong(start, false)).toEqual(["title"]);
  });

  it.each([
    "summary",
    "kind",
    "duties",
    "needs",
    "hiringSteps",
    "payMin",
    "payPeriod",
    "workplace",
    "city",
    "country",
    "hours",
    "closesOn",
  ])("does not publish without %s", (name) => {
    // The highest pay goes too, or it would be the only amount left.
    expect(wrong({ payMax: "", [name]: "" })).toEqual([name]);
  });

  it("forgets the city of a remote job", () => {
    const { values, errors } = read({ workplace: "remote_worldwide" });
    expect(errors).toEqual({});
    expect(values).toMatchObject({
      city: null,
      country: null,
      remoteCountries: [],
    });
  });

  it("needs the countries of a remote job that is not for everybody", () => {
    const from = (remoteCountries: string) =>
      read({ workplace: "remote", remoteCountries });
    expect(from("Kenya\nghana, GH").values.remoteCountries).toEqual([
      "GH",
      "KE",
    ]);
    expect(from("Kenya").errors).toEqual({});
    expect(from("").errors).toHaveProperty("remoteCountries");
    expect(from("Ghana\nNarnia").errors.remoteCountries).toContain("Narnia");
    // Left in the form by mistake, for a job at an office.
    expect(read({ remoteCountries: "Ghana" }).values.remoteCountries).toEqual(
      [],
    );
  });

  it("uses one amount for both ends", () => {
    expect(read({ payMax: "" }).values.payMax).toBe(3_800_000);
  });

  it.each([
    [{ payMin: "50000" }, "payMax"],
    [{ payMin: "", payMax: "44000" }, "payMin"],
    [{ payMin: "-5" }, "payMin"],
    [{ payMin: "0" }, "payMin"],
    [{ payMin: "lots" }, "payMin"],
    [{ payMin: "9999999999" }, "payMin"],
    [{ currency: "ZZZ" }, "currency"],
    [{ country: "ZZ" }, "country"],
    [{ timeZone: "Mars/Olympus" }, "timeZone"],
    [{ city: "<b>Leeds</b>" }, "city"],
    [{ closesOn: "2026-02-30" }, "closesOn"],
    [{ closesOn: "2026-06-09" }, "closesOn"],
    [{ closesOn: "2027-06-09" }, "closesOn"],
    [{ workplace: "the moon" }, "workplace"],
    [{ title: "x".repeat(101) }, "title"],
    [{ duties: "a\n".repeat(3) + "x".repeat(201) }, "duties"],
    [{ skills: Array.from({ length: 16 }, (_, n) => n).join() }, "skills"],
  ])("refuses %o", (changes, name) => {
    expect(wrong(changes)).toContain(name);
  });

  it("judges today where the job is", () => {
    // Noon UTC on 10 June is already 11 June in Kiritimati.
    const day = { closesOn: "2026-06-10" };
    expect(wrong({ ...day, timeZone: "UTC" })).toEqual([]);
    expect(wrong({ ...day, timeZone: "Pacific/Kiritimati" })).toEqual([
      "closesOn",
    ]);
  });

  it("removes characters the database cannot keep, and repeated lines", () => {
    const { values } = read({ title: "Bak\u0000er", duties: "Bake\n Bake \n" });
    expect(values.title).toBe("Bak er");
    expect(values.duties).toEqual(["Bake"]);
  });

  it("never returns a field that the form should not control", () => {
    const { values } = read({ companyId: "x", status: "open", slug: "x" });
    expect(Object.keys(values).sort()).toEqual(Object.keys(full).sort());
  });
});

describe("amounts", () => {
  it.each([
    ["13.50", "GBP", 1350],
    ["0.29", "GBP", 29],
    ["1 200", "EUR", 120_000],
    ["1500", "JPY", 1500],
    ["1500.5", "JPY", null],
    ["13.505", "GBP", null],
  ])("reads %s %s", (text, currency, expected) => {
    expect(readAmount(text, currency)).toBe(expected);
  });

  it("writes back what it read", () => {
    expect(writeAmount(1350, "GBP")).toBe("13.50");
    expect(writeAmount(3_800_000, "GBP")).toBe("38000");
    expect(writeAmount(1500, "JPY")).toBe("1500");
    expect(writeAmount(null, "GBP")).toBe("");
  });
});

describe("addresses", () => {
  it("keeps letters without their accents", () => {
    expect(slugify("  Café & Bar, Köln ")).toBe("cafe-bar-koln");
    expect(slugify("東京")).toBe("");
  });

  it("cannot be guessed", () => {
    expect(uniqueSlug("Head Chef", "Café")).toMatch(
      /^head-chef-cafe-[0-9a-f]{6}$/,
    );
    expect(uniqueSlug("東京")).toMatch(/^[0-9a-f]{6}$/);
  });
});

it("the company form needs every field, because all are public", () => {
  const { errors } = readCompanyForm(new FormData());
  expect(Object.keys(errors).sort()).toEqual(
    "about city country industry name tagline teamSize".split(" "),
  );
});
