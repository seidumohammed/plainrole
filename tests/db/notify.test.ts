/** Emails that wait: moves, times for interviews, and job alerts. */
import { asc, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  confirmAlert,
  deleteUnconfirmed,
  getAlert,
  MOST_ALERTS,
  requestAlert,
  sendNextAlert,
  stopAlert,
} from "@/alerts/alerts";
import { getApplication } from "@/applications/apply";
import { usualWords } from "@/applications/templates";
import {
  getApplicant,
  moveApplicant,
  stopMoveEmail,
} from "@/company/applicants";
import { cancelTime, getTime, setTime } from "@/company/appointments";
import { addJob } from "@/company/jobs";
import { NotAllowed, type Member } from "@/company/roles";
import { getTemplates, saveTemplate } from "@/company/templates";
import { findMember, startCompany } from "@/company/team";
import {
  alerts,
  applications,
  companies,
  emails,
  jobs,
  members,
  users,
  type Role,
} from "@/db/schema";
import type { Message } from "@/email/messages";
import type { Send } from "@/email/send";
import { sendNext } from "@/email/worker";
import type { JobValues } from "@/lib/job-form";
import { emptyTables, freshDatabase } from "../databases";

let { db, pool } = {} as Awaited<ReturnType<typeof freshDatabase>>;
let owner: Member, manager: Member, jobId: string, applicant: string;

const day = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const words = (more: Partial<JobValues> = {}): JobValues => ({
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
  ...more,
});

const person = async (name: string) => {
  const [user] = await db
    .insert(users)
    .values({ name, email: `${name.toLowerCase()}@example.com` })
    .returning();
  return user!;
};
const join = async (name: string, role: Role) => {
  const user = await person(name);
  await db
    .insert(members)
    .values({ userId: user.id, companyId: owner.companyId, role });
  return (await findMember(db, user.id))!;
};
const publish = async (more: Partial<JobValues> = {}) => {
  const saved = await addJob(db, owner, words(more), true);
  if (saved.result !== "saved") throw new Error(saved.result);
  return saved.id;
};

/** As if this many minutes had passed. Interview times stay where they are. */
async function later(minutes: number) {
  const back = sql`make_interval(mins => ${minutes}::int)`;
  await db.execute(
    sql`update application_events set created_at = created_at - ${back}`,
  );
  await db.execute(sql`update appointments
    set created_at = created_at - ${back}, ended_at = ended_at - ${back}`);
  await db.execute(sql`update emails set next_try_at = next_try_at - ${back}`);
}

async function send() {
  const sent: (Message & { to: string })[] = [];
  const keep: Send = async (_, to, message) => {
    sent.push({ to, ...message });
    return { done: true };
  };
  while (await sendNext(db, keep));
  return sent;
}
const subjects = async () => (await send()).map((email) => email.subject);
const waiting = async () =>
  (
    await db
      .select({ kind: emails.kind })
      .from(emails)
      .where(eq(emails.status, "waiting"))
      .orderBy(asc(emails.kind))
  ).map((email) => email.kind);
const shown = async () => (await getApplication(db, applicant))!;

beforeAll(async () => {
  ({ db, pool } = await freshDatabase("plainrole_notify"));
});
afterAll(() => pool?.end());

beforeEach(async () => {
  await emptyTables(db);
  const user = await person("Olive");
  await startCompany(db, user.id, {
    name: "Fennimore Books",
    industry: "Accounting",
    tagline: "Books kept in order",
    about: "We keep books.",
    teamSize: "40 people",
    city: "Leeds",
    country: "GB",
    website: null,
  });
  await db.update(companies).set({ standing: "approved" });
  owner = (await findMember(db, user.id))!;
  manager = await join("Max", "hiring_manager");
  jobId = await publish();
  const [made] = await db
    .insert(applications)
    .values({
      companyId: owner.companyId,
      jobId,
      name: "Ama",
      email: "ama@example.com",
      jobTitle: "Payroll Accountant",
      confirmedAt: sql`now()`,
    })
    .returning();
  applicant = made!.id;
});

describe("the email of a move", () => {
  const move = (
    from: Parameters<typeof moveApplicant>[3],
    to: Parameters<typeof moveApplicant>[4],
    text: string | null = `You are now at ${to}.`,
  ) => moveApplicant(db, owner, applicant, from, to, text);

  it("waits half an hour, and answers go to the recruiter", async () => {
    await move("new", "call");
    await later(29);
    expect(await send()).toEqual([]);
    await later(2);
    const [email, ...more] = await send();
    expect(more).toEqual([]);
    expect(email).toMatchObject({
      to: "ama@example.com",
      replyTo: "olive@example.com",
    });
    expect(email!.text).toContain("You are now at call.");
    const found = await getApplicant(db, owner, applicant);
    expect(found!.history[0]!.email).toMatchObject({ status: "sent" });
  });

  it("never says in its subject what was decided", async () => {
    await move("new", "turned_down", "We will not go further.");
    await later(31);
    const [email] = await send();
    expect(email!.subject).not.toMatch(/turned|not|sorry|unfortunately/i);
  });

  it("is replaced when somebody is moved again in time", async () => {
    await move("new", "turned_down");
    await move("turned_down", "interview");
    await later(31);
    const sent = await send();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.text).toContain("interview");
  });

  it("shows no trace of a slip that was put right", async () => {
    await move("new", "turned_down");
    await later(5);
    await move("turned_down", "new", null);
    // The slip is now more than half an hour old, and the repair is not.
    await later(26);
    expect((await shown()).step).toBe("new");
    await later(60);
    expect((await shown()).step).toBe("new");
    expect(await send()).toEqual([]);
  });

  it("can be stopped, and the move stays", async () => {
    await move("new", "call");
    await stopMoveEmail(db, owner, applicant);
    await later(31);
    expect(await send()).toEqual([]);
    expect((await shown()).step).toBe("call");
  });

  it("is not sent for a company that was blocked meanwhile", async () => {
    await move("new", "call");
    await db.update(companies).set({ standing: "blocked" });
    await later(31);
    expect(await send()).toEqual([]);
  });

  it("uses the company's own words once they are saved", async () => {
    await saveTemplate(db, owner, "call", "Hi {name}, shall we talk?");
    expect((await getTemplates(db, owner)).call).toContain("shall we");
    await saveTemplate(db, owner, "call", "");
    expect((await getTemplates(db, owner)).call).toBe(usualWords.call);
    await expect(saveTemplate(db, manager, "call", "Mine")).rejects.toThrow(
      NotAllowed,
    );
  });
});

describe("a time for an interview", () => {
  const at = (days: number) => ({
    day: day(days),
    time: "10:00",
    timeZone: "Africa/Accra",
    place: "The first floor",
  });
  const set = (days: number, seen: string | null = null) =>
    setTime(db, owner, applicant, seen, at(days));
  const invite = async () => {
    await moveApplicant(db, owner, applicant, "new", "interview");
    await later(31);
  };

  it("needs the right step and a time ahead", async () => {
    expect(await set(5)).toBe("wrong step");
    await invite();
    expect(await set(-1)).toBe("too soon");
    expect(await set(500)).toBe("too far");
    await expect(setTime(db, manager, applicant, null, at(5))).rejects.toThrow(
      NotAllowed,
    );
  });

  it("is announced after half an hour, with a reminder", async () => {
    await invite();
    expect(await set(5)).toBe("set");
    // Pressing twice adds nothing.
    expect(await set(5)).toBe("set");
    expect(await waiting()).toEqual([
      "appointment_set",
      "appointment_reminder",
    ]);
    expect((await shown()).time).toBeNull();
    await later(31);
    const sent = await send();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.text).toContain("10:00, Accra time (GMT)");
    expect((await shown()).time).toMatchObject({ place: "The first floor" });
    await later(5 * 24 * 60);
    expect(await subjects()).toHaveLength(1);
  });

  it("cancelled in time leaves nothing behind", async () => {
    await invite();
    await set(5);
    const seen = (await getTime(db, applicant))!.id;
    expect(await cancelTime(db, owner, applicant, seen)).toBe("cancelled");
    await later(6 * 24 * 60);
    expect(await send()).toEqual([]);
  });

  it("cancelled later is announced, and the reminder is not sent", async () => {
    await invite();
    await set(5);
    await later(31);
    await send();
    const seen = (await getTime(db, applicant))!.id;
    await cancelTime(db, owner, applicant, seen);
    await later(31);
    const sent = await send();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.subject).toMatch(/cancel/i);
    await later(6 * 24 * 60);
    expect(await send()).toEqual([]);
  });

  it("comes back with a move that is undone", async () => {
    await invite();
    await set(5);
    await later(31);
    await send();
    await moveApplicant(db, owner, applicant, "interview", "offer");
    expect(await getTime(db, applicant)).toBeNull();
    await moveApplicant(db, owner, applicant, "offer", "interview");
    expect(await getTime(db, applicant)).not.toBeNull();
    await later(31);
    expect(await send()).toEqual([]);
  });

  it("is not changed by somebody who saw an older one", async () => {
    await invite();
    await set(5);
    expect(await set(6)).toBe("changed");
  });
});

describe("a job alert", () => {
  const address = "kofi@example.com";
  const ask = (query = "category=finance", every = 1) =>
    requestAlert(db, " Kofi@Example.com ", query, every);
  const all = () => db.select().from(alerts).orderBy(asc(alerts.createdAt));
  const confirmed = async (query?: string, every?: number) => {
    await ask(query, every);
    const rows = await all();
    const newest = rows.at(-1)!;
    expect(await confirmAlert(db, newest.id)).toBe("confirmed");
    return newest.id;
  };
  /** The job came an hour ago, and the alert is due, looking back a day. */
  async function due() {
    await db.update(jobs).set({
      publishedAt: sql`now() - interval '1 hour'`,
      createdAt: sql`now() - interval '1 hour'`,
    });
    await db.update(alerts).set({
      seenUntil: sql`now() - interval '1 day'`,
      nextAt: sql`now()`,
    });
  }
  const run = async () => {
    while (await sendNextAlert(db));
    return send();
  };

  it("starts only when the address confirms it", async () => {
    await ask();
    const [email] = await send();
    expect(email).toMatchObject({ to: address });
    expect(email!.text).toContain("Finance");
    const [row] = await all();
    expect(row).toMatchObject({ email: address, confirmedAt: null });
    await db.update(jobs).set({ publishedAt: sql`now()` });
    expect(await run()).toEqual([]);
  });

  it("sends new jobs once, with a way to stop", async () => {
    await confirmed();
    await send();
    await due();
    const [email, ...more] = await run();
    expect(more).toEqual([]);
    expect(email!.subject).toContain("1 new job");
    expect(email!.text).toContain("Payroll Accountant");
    expect(email!.headers!["List-Unsubscribe"]).toContain("/api/alerts/");
    await db.update(alerts).set({ nextAt: sql`now()` });
    expect(await run()).toEqual([]);
  });

  it("says nothing when there is nothing new or nothing that fits", async () => {
    await confirmed("category=health");
    await send();
    await due();
    expect(await run()).toEqual([]);
    const [row] = await all();
    expect(row!.nextAt!.getTime()).toBeGreaterThan(Date.now());
    expect(row!.nextAt!.getUTCHours()).toBe(6);
  });

  it("leaves AI training out unless the search asks for it", async () => {
    await db.update(jobs).set({ kind: "ai_training" });
    await confirmed("q=payroll");
    await send();
    await due();
    expect(await run()).toEqual([]);
    await confirmed("category=ai_training");
    await send();
    await due();
    expect(await run()).toHaveLength(1);
  });

  it("is deleted when stopped, with its waiting email", async () => {
    const id = await confirmed();
    await send();
    await due();
    while (await sendNextAlert(db));
    await stopAlert(db, id);
    expect(await all()).toEqual([]);
    expect(await send()).toEqual([]);
    expect(await confirmAlert(db, id)).toBe("missing");
  });

  it("keeps one of each search, and no more than ten", async () => {
    await confirmed("category=finance", 1);
    const second = await confirmed("category=finance", 7);
    expect(await all()).toHaveLength(1);
    expect(await getAlert(db, second)).toMatchObject({ everyDays: 7 });
    // As if each was asked for in another hour.
    const nextHour = () =>
      db.update(emails).set({ createdAt: sql`now() - interval '2 hours'` });
    for (let n = 1; n < MOST_ALERTS; n++) {
      await nextHour();
      await confirmed(`q=word${n}`);
    }
    await nextHour();
    await ask("q=one+more");
    const extra = (await all()).at(-1)!;
    expect(await confirmAlert(db, extra.id)).toBe("too many");
  });

  it("cannot be used to fill a stranger's inbox", async () => {
    for (let n = 0; n < 8; n++) await ask(`q=word${n}`);
    expect(await send()).toHaveLength(5);
    expect(await all()).toHaveLength(5);
  });

  it("is forgotten after a day without confirmation", async () => {
    await ask();
    const [row] = await all();
    await db
      .update(alerts)
      .set({ createdAt: sql`now() - interval '25 hours'` });
    expect(await getAlert(db, row!.id)).toBeNull();
    await deleteUnconfirmed(db);
    expect(await all()).toEqual([]);
  });
});
