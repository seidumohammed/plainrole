import { describe, expect, it } from "vitest";
import { readJobicy } from "@/sources/jobicy";
import { jobicyJob } from "../jobicy";

const read = (changes = {}) => readJobicy(jobicyJob(7, changes), new Date());

describe("a job from Jobicy", () => {
  it("is put in our own form", () => {
    expect(read()).toMatchObject({
      source: "jobicy",
      sourceId: "7",
      applyUrl: "https://jobicy.com/jobs/7-nurse",
      employer: "Fell Care",
      kind: "nursing",
      hours: "full_time",
      contract: null,
      level: "senior",
      payMin: 4_000_000,
      payPeriod: "year",
      workplace: "remote",
      remoteCountries: ["GB", "IE"],
    });
  });

  it("believes the title about the hours, not the label", () => {
    const hours = (jobTitle: string) => read({ jobTitle })!.hours;
    expect(hours("Part Time Nurse")).toBe("part_time");
    expect(hours("Nurse (part-time)")).toBe("part_time");
    expect(hours("Nurse, part time or full time")).toBe("full_time");
    expect(
      read({ jobTitle: "Full-time Nurse", jobTypeSlugs: ["part-time"] })!.hours,
    ).toBe("full_time");
  });

  it("is open to everybody only when it says so", () => {
    expect(read({ jobGeo: "Anywhere" })).toMatchObject({
      workplace: "remote_worldwide",
      remoteCountries: [],
    });
  });

  it("ends on the last whole day before it expires", () => {
    const last = (expiryDate: string) => read({ expiryDate })!.closesOn;
    expect(last("2099-05-10T23:59:59+00:00")).toBe("2099-05-10");
    expect(last("2099-05-10T15:00:00+00:00")).toBe("2099-05-09");
  });

  it.each([
    ["no pay", { salaryMin: undefined, salaryMax: undefined }],
    ["no period for the pay", { salaryPeriod: undefined }],
    ["a region that is no country", { jobGeo: "Europe" }],
    ["a region beside a country", { jobGeo: "USA,  LATAM" }],
    ["no place", { jobGeo: "" }],
    ["any level", { jobLevelSlugs: ["any"] }],
    ["no closing date", { expiryDate: "" }],
    ["a date in the past", { expiryDate: "2020-01-01T00:00:00Z" }],
    ["a link to another site", { url: "https://example.com/jobs/7" }],
    ["no number", { id: "7" }],
  ])("is left out with %s", (_, changes) => {
    expect(read(changes)).toBeNull();
  });

  it.each([[null], [undefined], ["text"], [[]], [{}]])(
    "is left out when it is %j",
    (raw) => expect(readJobicy(raw, new Date())).toBeNull(),
  );
});
