import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  addJob,
  chooseManagers,
  closeJob,
  copyJob,
  deleteDraft,
  getJob,
  listJobs,
  listManagers,
  saveJob,
} from "@/company/jobs";
import { NotAllowed, type Member } from "@/company/roles";
import {
  acceptInvitation,
  cancelInvitation,
  changeMember,
  findInvitation,
  findMember,
  invite,
  listInvitations,
  listTeam,
  saveCompany,
  startCompany,
} from "@/company/team";
import { getCompany, getPublishedJob, listCompanies } from "@/db/queries";
import {
  companies,
  emails,
  invitations,
  jobManagers,
  jobs,
  members,
  sessions,
  users,
  type Role,
} from "@/db/schema";
import { unseal } from "@/email/seal";
import type { JobValues } from "@/lib/job-form";
import { emptyTables, freshDatabase } from "../databases";

let { db, pool } = {} as Awaited<ReturnType<typeof freshDatabase>>;
let owner: Member, recruiter: Member, manager: Member, stranger: Member;
const day = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

const about = {
  industry: "Accounting",
  tagline: "Books kept in order",
  about: "We keep books.",
  teamSize: "40 people",
  city: "Leeds",
  country: "GB",
  website: null,
};
const words = (): JobValues => ({
  title: "Payroll Accountant",
  summary: "Pay people correctly.",
  duties: ["Run the payroll"],
  needs: ["Care"],
  benefits: [],
  hiringSteps: ["A call"],
  skills: ["Payroll"],
  questions: [],
  kind: "accounting",
  remoteCountries: [],
  contract: "permanent",
  level: "mid",
  payMin: 3_800_000,
  payMax: 4_400_000,
  currency: "GBP",
  payPeriod: "year",
  workplace: "on_site",
  city: "Leeds",
  country: "GB",
  hours: "full_time",
  closesOn: day(20),
  timeZone: "Europe/London",
});

const person = async (name: string) => {
  const [user] = await db
    .insert(users)
    .values({ name, email: `${name.toLowerCase()}@example.com` })
    .returning();
  return user!;
};
const own = async (name: string, company: string) => {
  const user = await person(name);
  await startCompany(db, user.id, { name: company, ...about });
  await db.update(companies).set({ standing: "approved" });
  return (await findMember(db, user.id))!;
};
const join = async (name: string, role: Role) => {
  const user = await person(name);
  await db
    .insert(members)
    .values({ userId: user.id, companyId: owner.companyId, role });
  return (await findMember(db, user.id))!;
};
const write = async (publish: boolean, who = owner) => {
  const saved = await addJob(db, who, words(), publish);
  if (saved.result !== "saved") throw new Error(saved.result);
  return saved;
};
const row = async (id: string) =>
  (await db.select().from(jobs).where(eq(jobs.id, id)))[0]!;

beforeAll(async () => {
  ({ db, pool } = await freshDatabase("plainrole_company"));
});
afterAll(() => pool?.end());

beforeEach(async () => {
  await emptyTables(db);
  owner = await own("Olive", "Fennimore Books");
  recruiter = await join("Rae", "recruiter");
  manager = await join("Max", "hiring_manager");
  stranger = await own("Sam", "Other Books");
});

describe("who may do what", () => {
  const actions: [string, Role[], (who: Member) => Promise<unknown>][] = [
    ["add a job", ["owner", "recruiter"], (w) => write(false, w)],
    [
      "save a job",
      ["owner", "recruiter"],
      async (w) => saveJob(db, w, (await write(false)).id, 1, words(), false),
    ],
    [
      "close a job",
      ["owner", "recruiter"],
      async (w) => closeJob(db, w, (await write(true)).id),
    ],
    [
      "copy a job",
      ["owner", "recruiter"],
      async (w) => copyJob(db, w, (await write(false)).id),
    ],
    [
      "delete a draft",
      ["owner", "recruiter"],
      async (w) => deleteDraft(db, w, (await write(false)).id),
    ],
    [
      "choose managers",
      ["owner", "recruiter"],
      async (w) => chooseManagers(db, w, (await write(false)).id, []),
    ],
    [
      "list managers",
      ["owner", "recruiter"],
      async (w) => listManagers(db, w, (await write(false)).id),
    ],
    ["invite", ["owner"], (w) => invite(db, w, "new@example.com", "owner")],
    ["see invitations", ["owner"], async (w) => listInvitations(db, w)],
    [
      "cancel an invitation",
      ["owner"],
      (w) => cancelInvitation(db, w, crypto.randomUUID()),
    ],
    [
      "change a role",
      ["owner"],
      (w) => changeMember(db, w, recruiter.userId, "owner"),
    ],
    [
      "change the company",
      ["owner"],
      (w) => saveCompany(db, w, { name: "New", ...about }),
    ],
  ];
  for (const [name, allowed, act] of actions)
    it.each(["owner", "recruiter", "hiring_manager"] as const)(
      `${name}: %s`,
      async (role) => {
        const who = { owner, recruiter, hiring_manager: manager }[role];
        if (allowed.includes(role)) await act(who);
        else await expect(act(who)).rejects.toThrow(NotAllowed);
      },
    );
});

describe("other companies", () => {
  it("cannot see, change, close, copy or delete a job", async () => {
    const draft = await write(false);
    const open = await write(true);
    for (const { id } of [draft, open]) {
      const before = await row(id);
      expect(await getJob(db, stranger, id)).toBeNull();
      expect(
        await saveJob(db, stranger, id, before.version, words(), true),
      ).toEqual({ result: "missing" });
      expect(await closeJob(db, stranger, id)).toBeNull();
      expect(await copyJob(db, stranger, id)).toBeNull();
      expect(await deleteDraft(db, stranger, id)).toBe(false);
      expect(await chooseManagers(db, stranger, id, [])).toBe(false);
      expect(await row(id)).toEqual(before);
    }
    expect(await listJobs(db, stranger)).toEqual([]);
  });

  it("cannot see or change the team", async () => {
    expect((await listTeam(db, stranger)).map((p) => p.name)).toEqual(["Sam"]);
    expect(await changeMember(db, stranger, recruiter.userId, null)).toBe(
      "missing",
    );
    await invite(db, owner, "new@example.com", "recruiter");
    const [waiting] = await listInvitations(db, owner);
    await cancelInvitation(db, stranger, waiting!.id);
    expect(await listInvitations(db, stranger)).toEqual([]);
    expect(await listInvitations(db, owner)).toHaveLength(1);
  });

  it("cannot be given somebody else's hiring manager", async () => {
    const theirs = await addJob(db, stranger, words(), false);
    const id = (theirs as { id: string }).id;
    expect(await chooseManagers(db, stranger, id, [manager.userId])).toBe(true);
    expect(await db.select().from(jobManagers)).toEqual([]);
    // Even a mistake in our own code could not store the link.
    for (const companyId of [owner.companyId, stranger.companyId])
      await expect(
        db
          .insert(jobManagers)
          .values({ jobId: id, userId: manager.userId, companyId }),
      ).rejects.toThrow();
  });

  it("odd ids are simply not found", async () => {
    for (const id of ["", "1", "' or 1=1 --", "../team"]) {
      expect(await getJob(db, owner, id)).toBeNull();
      expect(await closeJob(db, owner, id)).toBeNull();
      expect(await changeMember(db, owner, id, null)).toBe("missing");
    }
  });
});

describe("hiring managers", () => {
  it("see only the jobs they are chosen for", async () => {
    const chosen = await write(true);
    const other = await write(true);
    expect(await listJobs(db, manager)).toEqual([]);
    // Someone who is not a hiring manager is left out.
    await chooseManagers(db, recruiter, chosen.id, [
      manager.userId,
      recruiter.userId,
    ]);
    expect(await db.select().from(jobManagers)).toHaveLength(1);
    expect((await listJobs(db, manager)).map((job) => job.id)).toEqual([
      chosen.id,
    ]);
    expect(await getJob(db, manager, chosen.id)).not.toBeNull();
    expect(await getJob(db, manager, other.id)).toBeNull();
    expect(await listManagers(db, owner, chosen.id)).toMatchObject([
      { name: "Max", chosen: true },
    ]);
    await chooseManagers(db, recruiter, chosen.id, []);
    expect(await getJob(db, manager, chosen.id)).toBeNull();
  });
});

describe("publishing", () => {
  it("keeps a draft and its company away from the public", async () => {
    const draft = await write(false);
    expect(await getPublishedJob(db, draft.jobSlug)).toBeNull();
    expect(await listCompanies(db)).toEqual([]);
    expect(await getCompany(db, owner.companySlug)).toBeNull();
    const saved = await saveJob(db, owner, draft.id, 1, words(), true);
    expect(saved).toMatchObject({ result: "saved" });
    const { jobSlug } = saved as { jobSlug: string };
    expect(jobSlug).toMatch(/^payroll-accountant-fennimore-books-[0-9a-f]{6}$/);
    expect(await getPublishedJob(db, jobSlug)).not.toBeNull();
    expect((await getCompany(db, owner.companySlug))!.jobs).toHaveLength(1);
  });

  it("keeps the address and date of an open job when it is edited", async () => {
    const open = await write(true);
    const before = await row(open.id);
    await saveJob(
      db,
      owner,
      open.id,
      before.version,
      { ...words(), title: "Senior Payroll Accountant" },
      true,
    );
    const after = await row(open.id);
    expect(after.title).toBe("Senior Payroll Accountant");
    expect(after.slug).toBe(before.slug);
    expect(after.publishedAt).toEqual(before.publishedAt);
  });

  it("does not save an open job without the checks for public jobs", async () => {
    const open = await write(true);
    const { version } = await row(open.id);
    expect(
      await saveJob(db, owner, open.id, version, words(), false),
    ).toMatchObject({ result: "changed" });
  });

  it("needs the company details, and saves nothing without them", async () => {
    await db.update(companies).set({ about: "" });
    expect(await addJob(db, owner, words(), true)).toEqual({
      result: "company incomplete",
    });
    expect(await addJob(db, owner, words(), false)).toMatchObject({
      result: "saved",
    });
  });

  it("does not let an old form overwrite newer work", async () => {
    const { id } = await write(false);
    const save = (title: string) =>
      saveJob(db, owner, id, 1, { ...words(), title }, false);
    const results = await Promise.all([save("First"), save("Second")]);
    expect(results.map(({ result }) => result).sort()).toEqual([
      "changed",
      "saved",
    ]);
    expect((await row(id)).version).toBe(2);
  });
});

describe("closing", () => {
  it("is final", async () => {
    const { id } = await write(true);
    expect(await closeJob(db, recruiter, id)).not.toBeNull();
    expect(await closeJob(db, recruiter, id)).toBeNull();
    const { version } = await row(id);
    expect(await saveJob(db, owner, id, version, words(), true)).toEqual({
      result: "closed",
    });
    expect(await deleteDraft(db, owner, id)).toBe(false);
    for (const status of ["open", "draft"] as const)
      await expect(
        db.update(jobs).set({ status }).where(eq(jobs.id, id)),
      ).rejects.toMatchObject({
        cause: { constraint: "job_status_moves_forward" },
      });
  });

  it("happens by itself when the closing date passes", async () => {
    const { id } = await write(true);
    await db
      .update(jobs)
      .set({ closesOn: day(-3) })
      .where(eq(jobs.id, id));
    expect(await listJobs(db, owner)).toMatchObject([{ id, stage: "closed" }]);
    const { version } = await row(id);
    // A later date must not bring it back.
    expect(await saveJob(db, owner, id, version, words(), true)).toEqual({
      result: "closed",
    });
  });

  it("can be followed by a copy, which starts as a draft", async () => {
    const { id } = await write(true);
    await closeJob(db, owner, id);
    const copy = await row((await copyJob(db, owner, id))!);
    expect(copy).toMatchObject({
      title: "Payroll Accountant",
      status: "draft",
      version: 1,
      closesOn: null,
      publishedAt: null,
      companyId: owner.companyId,
    });
  });
});

/** Invites, then reads the private link in the waiting email. */
async function inviteLink(address: string, role: Role): Promise<string> {
  expect(await invite(db, owner, address, role)).toBe("invited");
  const [email] = await db
    .select()
    .from(emails)
    .where(eq(emails.status, "waiting"));
  expect(email!.recipient).toBe(address.trim().toLowerCase());
  const { text } = JSON.parse(unseal(email!.id, email!.sealed!));
  return text.match(/\/invite\/([\w-]+)/)[1];
}

describe("invitations", () => {
  const start = async () => {
    const token = await inviteLink(" New@Example.com ", "recruiter");
    return { token, user: await person("New") };
  };

  it("work once, for the invited address only", async () => {
    const { token, user } = await start();
    const other = await person("Other");
    expect(await findInvitation(db, token)).toEqual({
      email: "new@example.com",
      role: "recruiter",
      companyName: "Fennimore Books",
    });
    expect(await acceptInvitation(db, other, token)).toBe("missing");
    const both = await Promise.all([
      acceptInvitation(db, user, token),
      acceptInvitation(db, user, token),
    ]);
    expect(both.filter((result) => result === "joined")).toHaveLength(1);
    expect(await findMember(db, user.id)).toMatchObject({
      companyId: owner.companyId,
      role: "recruiter",
    });
    expect(await findInvitation(db, token)).toBeNull();
  });

  it("do not store the secret", async () => {
    const { token } = await start();
    const [saved] = await db.select().from(invitations);
    expect(JSON.stringify(saved)).not.toContain(token);
    expect(await findInvitation(db, saved!.tokenHash)).toBeNull();
  });

  it("stop working when replaced, cancelled or too old", async () => {
    const { token, user } = await start();
    const second = await inviteLink("new@example.com", "owner");
    expect(await acceptInvitation(db, user, token)).toBe("missing");
    const [waiting] = await listInvitations(db, owner);
    await cancelInvitation(db, owner, waiting!.id);
    expect(await acceptInvitation(db, user, second)).toBe("missing");
    const third = await inviteLink("new@example.com", "owner");
    await db.update(invitations).set({ expiresAt: new Date() });
    expect(await acceptInvitation(db, user, third)).toBe("missing");
    expect(await findMember(db, user.id)).toBeNull();
  });

  it("cannot move someone out of another company, and stay unused", async () => {
    const token = await inviteLink(stranger.email, "recruiter");
    const user = { id: stranger.userId, email: stranger.email };
    expect(await acceptInvitation(db, user, token)).toBe("has a company");
    expect((await findMember(db, user.id))!.companyId).toBe(stranger.companyId);
    expect(await findInvitation(db, token)).not.toBeNull();
  });

  it("are not made for somebody already in the team", async () => {
    expect(await invite(db, owner, recruiter.email, "owner")).toBe(
      "already in team",
    );
    expect(await db.$count(emails)).toBe(0);
  });

  it("stop the email that has not gone when cancelled or replaced", async () => {
    await inviteLink("new@example.com", "recruiter");
    await inviteLink("new@example.com", "owner");
    const waiting = () => db.$count(emails, eq(emails.status, "waiting"));
    expect(await waiting()).toBe(1);
    const [row] = await listInvitations(db, owner);
    expect(row).toMatchObject({ role: "owner", emailStatus: "waiting" });
    await cancelInvitation(db, owner, row!.id);
    expect(await waiting()).toBe(0);
  });

  it("are limited to 20 a day, even when sent together", async () => {
    const ask = (n: number) =>
      invite(db, owner, `person${n}@example.com`, "recruiter");
    const results = await Promise.all([...Array(24).keys()].map(ask));
    expect(results.filter((result) => result === "invited")).toHaveLength(20);
    expect(results.filter((result) => result === "too many")).toHaveLength(4);
    expect(await invite(db, stranger, "a@example.com", "owner")).toBe(
      "invited",
    );
  });
});

describe("the team", () => {
  it("always keeps an owner, even when two leave together", async () => {
    expect(await changeMember(db, owner, owner.userId, null)).toBe(
      "last owner",
    );
    await changeMember(db, owner, recruiter.userId, "owner");
    const second = { ...recruiter, role: "owner" as const };
    // Each removes the other. One must lose.
    const results = await Promise.allSettled([
      changeMember(db, owner, second.userId, null),
      changeMember(db, second, owner.userId, null),
    ]);
    const values = results.map((r) => r.status === "fulfilled" && r.value);
    expect(values.sort()).toEqual(["done", "missing"]);
    const team = await listTeam(db, owner);
    expect(team.filter(({ role }) => role === "owner")).toHaveLength(1);
  });

  it("loses access at once when removed", async () => {
    await db.insert(sessions).values({
      userId: manager.userId,
      token: "t",
      expiresAt: new Date(Date.now() + 1000_000),
    });
    const { id } = await write(true);
    await chooseManagers(db, owner, id, [manager.userId]);
    expect(await changeMember(db, owner, manager.userId, null)).toBe("done");
    expect(await findMember(db, manager.userId)).toBeNull();
    expect(await db.select().from(sessions)).toEqual([]);
    expect(await db.select().from(jobManagers)).toEqual([]);
    // Someone holding an old copy of their role still reaches nothing.
    expect(await listJobs(db, manager)).toEqual([]);
  });

  it("gives two companies of the same name different addresses", async () => {
    const twin = await own("Tina", "Fennimore Books");
    expect(owner.companySlug).toBe("fennimore-books");
    expect(twin.companySlug).toMatch(/^fennimore-books-[0-9a-f]{6}$/);
  });

  it("lets a person start only one company", async () => {
    const values = { name: "Second", ...about };
    expect(await startCompany(db, owner.userId, values)).toBe(false);
    expect(await db.select().from(companies)).toHaveLength(2);
  });
});
