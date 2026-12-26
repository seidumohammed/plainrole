import { afterEach, describe, expect, it, vi } from "vitest";
import { makeAdmin, passwordFits, readAdmins } from "@/admin/admins";
import { codeFor, findStep, isSecret, newSecret, stepAt } from "@/admin/code";
import { isFreeEmail } from "@/admin/words";
import { readCompanyForm } from "@/lib/company-form";
import { outsideSources } from "@/lib/settings";
import { tooMany } from "@/lib/visitors";

// The secret of the examples in RFC 6238, "12345678901234567890".
const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("the code of an authenticator app", () => {
  it.each([
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
    [20000000000, "353130"],
  ])("matches the published example for second %i", (second, code) => {
    expect(codeFor(secret, stepAt(new Date(second * 1000)))).toBe(code);
  });

  it("forgives a clock that is half a minute wrong, and no more", () => {
    const now = new Date(1234567890_000);
    const step = stepAt(now);
    for (const near of [step - 1, step, step + 1])
      expect(findStep(secret, codeFor(secret, near), now)).toBe(near);
    for (const far of [step - 2, step + 2])
      expect(findStep(secret, codeFor(secret, far), now)).toBeNull();
    for (const wrong of ["", "12345", "1234567", "abcdef"])
      expect(findStep(secret, wrong, now)).toBeNull();
  });

  it("starts from a new secret each time", () => {
    const made = new Set(Array.from({ length: 50 }, newSecret));
    expect(made.size).toBe(50);
    expect([...made].every(isSecret)).toBe(true);
  });
});

describe("the ADMINS setting", () => {
  it("holds several people, and never a password", async () => {
    const setting = [
      await makeAdmin("Esi Example", "a long password 1", secret),
      await makeAdmin("Kofi Example", "a long password 2", newSecret()),
    ].join(", ");
    expect(setting).not.toContain("password");
    const admins = readAdmins(setting);
    expect(admins.map(({ name }) => name)).toEqual([
      "Esi Example",
      "Kofi Example",
    ]);
    expect(await passwordFits(admins[0]!, "a long password 1")).toBe(true);
    expect(await passwordFits(admins[0]!, "a long password 2")).toBe(false);
  });

  it("is empty when nobody is named, and refuses a mistake", async () => {
    expect(readAdmins("")).toEqual([]);
    const good = await makeAdmin("Esi", "a long password", secret);
    for (const wrong of ["Esi", good.slice(0, -1), `${good}:x`, `${good},`])
      expect(() => readAdmins(wrong)).toThrow("ADMINS is not complete");
    expect(() => readAdmins(`${good},${good}`)).toThrow("twice");
  });
});

describe("the OUTSIDE_JOBS setting", () => {
  afterEach(() => vi.unstubAllEnvs());
  it.each([
    ["off", []],
    ["himalayas", ["himalayas"]],
    ["himalayas, jobicy,himalayas", ["himalayas", "jobicy"]],
  ])("reads %s", (setting, names) => {
    vi.stubEnv("OUTSIDE_JOBS", setting);
    expect(outsideSources()).toEqual(names);
  });
  it.each(["himalaya", "himalayas,", "toString"])("refuses %s", (setting) => {
    vi.stubEnv("OUTSIDE_JOBS", setting);
    expect(outsideSources).toThrow("unknown platform");
  });
});

it("limits each visitor alone", () => {
  const from = (address: string) => new Headers({ "x-forwarded-for": address });
  const once = (address: string) => tooMany("test", from(address), 2, 60_000);
  expect([1, 2, 3].map(() => once("10.0.0.1"))).toEqual([false, false, true]);
  expect(once("10.0.0.2")).toBe(false);
  // One home has many of the long addresses.
  expect([1, 2, 3].map((last) => once(`2001:db8:1:2:3:4:5:${last}`))).toEqual([
    false,
    false,
    true,
  ]);
});

it("notices free email addresses", () => {
  expect(isFreeEmail("someone@gmail.com")).toBe(true);
  expect(isFreeEmail("someone@Yahoo.co.uk")).toBe(true);
  expect(isFreeEmail("someone@notgmail.com")).toBe(false);
  expect(isFreeEmail("someone@example.com")).toBe(false);
});

describe("the website of a company", () => {
  const read = (website: string) => {
    const form = new FormData();
    form.set("website", website);
    const { values, errors } = readCompanyForm(form);
    return errors.website ? "refused" : values.website;
  };
  it("may be empty, and is made a full address", () => {
    expect(read("")).toBeNull();
    expect(read("example.com")).toBe("https://example.com/");
    expect(read("http://example.com/a")).toBe("http://example.com/a");
  });
  it.each(["javascript:alert(1)", "example", "a b.com", "ftp://x"])(
    "refuses %s",
    (text) => expect(read(text)).toBe("refused"),
  );
});
