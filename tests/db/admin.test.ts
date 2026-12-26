import { desc, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { makeAdmin, readAdmins, type Admin } from "@/admin/admins";
import { codeFor, newSecret, stepAt } from "@/admin/code";
import {
  decideCompany,
  decideJob,
  findJobs,
  getCompany,
  getJob,
  listCompanies,
  listEvents,
  listReported,
  overview,
  whyBlocked,
} from "@/admin/moderate";
import { endSession, findSession, startSession } from "@/admin/sessions";
import { addJob, saveJob } from "@/company/jobs";
import type { Member } from "@/company/roles";
import { findMember, saveCompany } from "@/company/team";
import { getCompany as getPublicCompany, getPublishedJob } from "@/db/queries";
import {
  adminSessions,
  companies,
  emails,
  jobs,
  members,
  reports,
  users,
} from "@/db/schema";
import { searchJobs } from "@/db/search";
import { readFilters } from "@/lib/filters";
import type { JobValues } from "@/lib/job-form";
import { addReport } from "@/reports/add";
import { freshDatabase } from "../databases";

let { db, pool } = {} as Awaited<ReturnType<typeof freshDatabase>>;
let member: Member;
const about = {
  industry: "Accounting",
  tagline: "Books kept in order",
  about: "We keep books.",
  teamSize: "40 people",
  city: "Leeds",
  country: "GB",
  website: null,
};
const words: JobValues = {
  title: "Payroll Lead",
  summary: "Pay people correctly.",
  kind: "accounting",
  hours: "full_time",
  payMin: 3_800_000,
  payMax: 4_400_000,
  currency: "GBP",
  payPeriod: "year",
  workplace: "on_site",
  city: "Leeds",
  country: "GB",
  remoteCountries: [],
  closesOn: "2099-01-31",
  timeZone: "Europe/London",
  duties: ["Run the payroll"],
  needs: ["Care"],
  skills: [],
  contract: "permanent",
  level: "mid",
  benefits: [],
  hiringSteps: ["A call"],
  questions: [],
};

const seen = async () =>
  (await searchJobs(db, readFilters({}))).jobs.map(({ title }) => title);
const publish = async (title = "Payroll Lead") => {
  const saved = await addJob(db, member, { ...words, title }, true);
  if (saved.result !== "saved") throw new Error(saved.result);
  return saved;
};
const decide = (
  from: "waiting" | "approved" | "blocked",
  to: "approved" | "blocked",
  reason = "Checked their website",
) => decideCompany(db, "Esi", member.companyId, from, to, reason);

beforeAll(async () => {
  ({ db, pool } = await freshDatabase("plainrole_admin"));
});
beforeEach(async () => {
  await db.execute(
    sql`truncate companies, users, emails, admin_sessions, admin_events,
      reports cascade`,
  );
  const [user] = await db
    .insert(users)
    .values({
      id: crypto.randomUUID(),
      name: "Olive Owner",
      email: "olive@example.com",
      emailVerified: true,
    })
    .returning();
  const [company] = await db
    .insert(companies)
    .values({ name: "Larkmoor", slug: "larkmoor", ...about })
    .returning();
  await db
    .insert(members)
    .values({ userId: user!.id, companyId: company!.id, role: "owner" });
  member = (await findMember(db, user!.id))!;
});
afterAll(() => pool?.end());

describe("a new company", () => {
  it("can publish, but the public sees nothing before approval", async () => {
    const { jobSlug, id } = await publish();
    expect(member.standing).toBe("waiting");
    expect(await seen()).toEqual([]);
    expect(await getPublishedJob(db, jobSlug)).toBeNull();
    expect(await addReport(db, jobSlug, "scam", "")).toBe(false);
    // The company can still work on it.
    const again = { ...words, title: "Payroll Manager" };
    const { version } = (await getJob(db, id))!.job;
    expect((await saveJob(db, member, id, version, again, true)).result).toBe(
      "saved",
    );
    await db.update(jobs).set({ publishedAt: sql`now() - interval '5 days'` });

    expect(await listCompanies(db, "waiting")).toMatchObject([
      { name: "Larkmoor", published: 1 },
    ]);
    expect(await decide("waiting", "approved")).toEqual({
      result: "done",
      slug: "larkmoor",
    });
    expect(await seen()).toEqual(["Payroll Manager"]);
    // Visitors first see it now, so its age counts from now.
    const { job } = (await getPublishedJob(db, jobSlug))!;
    expect(Date.now() - job.publishedAt!.getTime()).toBeLessThan(60_000);
    const [email] = await db.select().from(emails);
    expect(email).toMatchObject({
      recipient: "olive@example.com",
      kind: "company_approved",
    });
  });

  it("waits again after it changes its name, and only then", async () => {
    await publish();
    await decide("waiting", "approved");
    const save = (name: string) =>
      saveCompany(db, member, { ...about, name, city: "York" });
    expect(await save("Larkmoor")).toBe("approved");
    expect(await seen()).toHaveLength(1);
    expect(await save("Famous Bank")).toBe("waiting");
    expect(await seen()).toEqual([]);
    // A second approval does not make old jobs look new.
    const old = new Date("2026-01-05T00:00:00Z");
    await db.update(jobs).set({ publishedAt: old });
    await decide("waiting", "approved");
    expect((await db.select().from(jobs))[0]!.publishedAt).toEqual(old);
  });

  it("cannot fill the site with jobs", async () => {
    for (let n = 1; n <= 20; n++) await publish(`Job ${n}`);
    const tooMany = await addJob(db, member, words, true);
    expect(tooMany).toEqual({ result: "too many" });
    expect(await db.$count(jobs)).toBe(20);
    expect((await addJob(db, member, words, false)).result).toBe("saved");
    // Changing a job that is already public is not publishing one more.
    const [one] = await db.select().from(jobs).where(eq(jobs.title, "Job 1"));
    const changed = await saveJob(
      db,
      member,
      one!.id,
      one!.version,
      words,
      true,
    );
    expect(changed.result).toBe("saved");
  });
});

describe("blocking a company", () => {
  it("takes it off the site, with a reason it can read", async () => {
    const { jobSlug } = await publish();
    await decide("waiting", "approved");
    await decide("approved", "blocked", "Asked an applicant for money");
    expect(await seen()).toEqual([]);
    expect(await getPublishedJob(db, jobSlug)).toBeNull();
    expect((await findMember(db, member.userId))!.standing).toBe("blocked");
    expect(await whyBlocked(db, member.companyId)).toBe(
      "Asked an applicant for money",
    );
    const [email] = await db
      .select()
      .from(emails)
      .where(eq(emails.kind, "company_blocked"));
    expect(email!.recipient).toBe("olive@example.com");
    // Its owner cannot get out of it by saving the details.
    expect(await saveCompany(db, member, { ...about, name: "New name" })).toBe(
      "blocked",
    );
    await decide("blocked", "approved", "It was a mistake");
    expect(await seen()).toHaveLength(1);
  });

  it("changes nothing when a colleague decided first", async () => {
    const both = await Promise.all([
      decide("waiting", "approved"),
      decide("waiting", "blocked"),
    ]);
    expect(both.map(({ result }) => result).sort()).toEqual([
      "changed",
      "done",
    ]);
    expect(await listEvents(db)).toHaveLength(1);
    expect(await decide("approved", "approved")).toEqual({ result: "changed" });
    for (const id of ["no-id", crypto.randomUUID()])
      expect(
        await decideCompany(db, "Esi", id, "waiting", "approved", "x"),
      ).toEqual({ result: "missing" });
  });
});

describe("a reported job", () => {
  it("is hidden, and its reports are closed", async () => {
    const { jobSlug, id } = await publish();
    await decide("waiting", "approved");
    await addReport(db, jobSlug, "asks_for_money", "They want a fee.");
    await addReport(db, jobSlug, "scam", "");
    expect(await listReported(db)).toMatchObject([
      {
        jobId: id,
        employer: "Larkmoor",
        total: 2,
        reasons: ["asks_for_money", "scam"],
        first: expect.any(Date),
      },
    ]);
    expect((await overview(db)).reported).toBe(1);

    expect(await decideJob(db, "Esi", id, "hid_job", "A fee")).toEqual({
      result: "done",
      jobSlug,
      companySlug: "larkmoor",
    });
    expect(await seen()).toEqual([]);
    expect(await getPublishedJob(db, jobSlug)).toBeNull();
    expect((await getPublicCompany(db, "larkmoor"))?.jobs ?? []).toEqual([]);
    expect(await listReported(db)).toEqual([]);
    // Publishing it again does not bring it back.
    const { version } = (await getJob(db, id))!.job;
    expect((await saveJob(db, member, id, version, words, true)).result).toBe(
      "saved",
    );
    expect(await seen()).toEqual([]);
    expect(await findJobs(db, "payroll", true)).toHaveLength(1);

    const again = () => decideJob(db, "Esi", id, "showed_job", "All clear");
    expect((await again()).result).toBe("done");
    expect((await again()).result).toBe("changed");
    expect(await seen()).toHaveLength(1);
    expect(
      (await decideJob(db, "Esi", id, "dismissed_reports", "x")).result,
    ).toBe("changed");
  });

  it("keeps a limited number of reports that wait", async () => {
    const { jobSlug } = await publish();
    await decide("waiting", "approved");
    for (let n = 0; n < 52; n++) await addReport(db, jobSlug, "other", "x");
    expect(await db.$count(reports)).toBe(50);
  });

  it("leaves its reports behind when it is removed", async () => {
    const { jobSlug } = await publish();
    await decide("waiting", "approved");
    await addReport(db, jobSlug, "scam", "");
    await db.delete(jobs);
    expect((await db.select().from(reports))[0]).toMatchObject({
      jobId: null,
      jobTitle: "Payroll Lead",
      employer: "Larkmoor",
    });
    expect((await overview(db)).reported).toBe(0);
  });
});

it("never shows a draft to an administrator", async () => {
  const draft = await addJob(db, member, words, false);
  if (draft.result !== "saved") throw new Error();
  expect((await getCompany(db, member.companyId))!.jobs).toEqual([]);
  expect(await getJob(db, draft.id)).toBeNull();
  expect(await findJobs(db, "", false)).toEqual([]);
  expect((await decideJob(db, "Esi", draft.id, "hid_job", "x")).result).toBe(
    "missing",
  );
});

it("treats signs in a search as plain text", async () => {
  await publish("100% remote_ish");
  expect(await findJobs(db, "100%", false)).toHaveLength(1);
  expect(await findJobs(db, "e_i", false)).toHaveLength(1);
  expect(await findJobs(db, "1%e", false)).toEqual([]);
  expect(await findJobs(db, "larkmoor", false)).toHaveLength(1);
});

describe("an administrator's session", () => {
  const password = "a long password";
  let admins: Admin[] = [];
  const now = new Date();
  const code = (shift = 0) => codeFor(admins[0]!.secret, stepAt(now) + shift);
  const signIn = (changes = {}) =>
    startSession(
      db,
      admins,
      { name: "Esi", password, code: code(), ...changes },
      now,
    );
  beforeAll(async () => {
    admins = readAdmins(await makeAdmin("Esi", password, newSecret()));
  });

  it("needs all three answers", async () => {
    for (const wrong of [
      { name: "Kofi" },
      { password: "another password" },
      { code: "000000" === code() ? "000001" : "000000" },
    ])
      expect(await signIn(wrong)).toBeNull();
    expect(await listEvents(db)).toEqual([]);
    const token = await signIn({ name: "esi" });
    expect(await findSession(db, admins, token!)).toBe("Esi");
    expect(await listEvents(db)).toMatchObject([{ action: "signed_in" }]);
    // What is stored cannot be used as the cookie.
    const [row] = await db.select().from(adminSessions);
    expect(row!.tokenHash).not.toBe(token);
    expect(await findSession(db, admins, row!.tokenHash)).toBeNull();
  });

  it("takes each code once, even twice at the same moment", async () => {
    const both = await Promise.all([signIn(), signIn()]);
    expect(both.filter(Boolean)).toHaveLength(1);
    // Not after signing out either.
    await endSession(db, admins, both.find(Boolean)!);
    expect(await signIn()).toBeNull();
    expect(await signIn({ code: code(1) })).not.toBeNull();
  });

  it("ends by signing out, by time, and with a new password", async () => {
    const token = (await signIn())!;
    const changed = readAdmins(
      await makeAdmin("Esi", "a new password", admins[0]!.secret),
    );
    expect(await findSession(db, changed, token)).toBeNull();
    expect(await findSession(db, [], token)).toBeNull();
    expect(await findSession(db, admins, token)).toBe("Esi");
    await db
      .update(adminSessions)
      .set({ expiresAt: sql`now() - interval '1 second'` });
    expect(await findSession(db, admins, token)).toBeNull();
    const second = (await signIn({ code: code(-1) }))!;
    await endSession(db, admins, second);
    expect(await findSession(db, admins, second)).toBeNull();
  });
});

it("lists the newest event first", async () => {
  await decide("waiting", "approved", "one");
  await decide("approved", "blocked", "two");
  expect((await listEvents(db)).map(({ reason }) => reason)).toEqual([
    "two",
    "one",
  ]);
  const newest = await db
    .select()
    .from(companies)
    .orderBy(desc(companies.createdAt));
  expect(newest[0]!.standing).toBe("blocked");
});
