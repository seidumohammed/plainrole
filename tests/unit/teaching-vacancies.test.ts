import { describe, expect, it } from "vitest";
import { guessKind, isAiTraining } from "@/lib/categories";
import { readPay, readTeachingVacancy } from "@/sources/teaching-vacancies";
import { schoolJob } from "../teaching-vacancies";

const read = (more?: object) =>
  readTeachingVacancy(schoolJob("maths", more), new Date());
const pay = (value: string) => ({ baseSalary: { value: { value } } });

describe("pay as schools write it", () => {
  it.each<[string, boolean, number, number, string]>([
    ["£34,761.00 Annually (Actual)", true, 34761, 34761, "year"],
    ["£13.91-£14.13 per hour", false, 13.91, 14.13, "hour"],
    ["£34,069 - £52,835", true, 34069, 52835, "year"],
    ["£7,978 actual pa", false, 7978, 7978, "year"],
    ["£18.00 Hourly\n\r(£35,100 FTE) More words", false, 18, 18, "hour"],
  ])("reads %s", (text, fullTime, low, high, period) => {
    expect(readPay(text, fullTime)).toEqual({ low, high, period });
  });

  it.each<[string, boolean]>([
    ["Up to £38,144", true],
    ["£34,069.00 - £46,939.00 Annually (FTE)", false],
    ["£27,709 to £29,071 (pro rata £25,666)", true],
    ["£27,708.00 Annually (FTE)\nActual salary £15,078", true],
    ["£13.27 & £13.91 per hour", false],
    ["£21.620-38 actual pa", true],
    ["£26,016.00 Monthly", false],
    ["Teachers Main Pay Scale", true],
    ["£28,955 - £40,479", false],
  ])("refuses %s", (text, fullTime) => {
    expect(readPay(text, fullTime)).toBeNull();
  });
});

describe("a job in a school", () => {
  it("is on site, with no level, and keeps the school's words on pay", () => {
    expect(read()).toMatchObject({
      source: "teaching-vacancies",
      sourceId: "maths",
      title: "Maths Teacher",
      employer: "Fell Primary School",
      workplace: "on_site",
      city: "Leeds",
      country: "GB",
      remoteCountries: [],
      level: null,
      hours: "full_time",
      kind: "teaching",
      payMin: 3_406_900,
      payMax: 4_694_000,
      currency: "GBP",
      payPeriod: "year",
    });
    expect(read()!.description).toContain("£34,069 - £46,940");
    expect(read()!.summary).toBe("Teach & support.");
  });

  it("is left out when a fact is missing or could be either", () => {
    expect(read(pay("Negotiable"))).toBeNull();
    expect(read({ employmentType: ["FULL_TIME", "PART_TIME"] })).toBeNull();
    expect(read({ jobLocation: null })).toBeNull();
    expect(read({ validThrough: "2001-01-01T00:00:00Z" })).toBeNull();
    expect(read({ url: "https://elsewhere.example/jobs/x" })).toBeNull();
  });
});

describe("freelance work that trains AI", () => {
  const job = (more: Partial<Parameters<typeof isAiTraining>[0]>) =>
    isAiTraining({
      title: "Lawyer",
      employer: "Fell & Co",
      description: "Advise clients.",
      contract: "contractor",
      ...more,
    });

  it("is known by title, by employer or by what it says", () => {
    expect(job({ title: "AI Trainer (Maths)" })).toBe(true);
    expect(job({ employer: "micro1" })).toBe(true);
    expect(job({ description: "You will help train our AI models." })).toBe(
      true,
    );
  });

  it("is not the staff of such a company, or an engineer", () => {
    expect(job({})).toBe(false);
    const staff = { employer: "micro1", contract: undefined };
    expect(job({ ...staff, hours: "full_time" })).toBe(false);
    expect(job({ employer: "micro1", contract: "permanent" })).toBe(false);
    expect(guessKind("Machine Learning Engineer")).toBe("machine_learning");
  });
});
