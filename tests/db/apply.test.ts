import { eq, sql } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  apply,
  confirmApplication,
  getApplication,
  replaceCv,
} from "@/applications/apply";
import {
  deleteUnconfirmed,
  doNextFile,
  keepFile,
  nextFileDue,
} from "@/applications/files";
import { readLink } from "@/applications/links";
import { standIn, type Scan } from "@/applications/scan";
import type { Store } from "@/applications/store";
import {
  addNote,
  countSteps,
  getApplicant,
  listApplicants,
  moveApplicant,
  openCv,
  removeNote,
} from "@/company/applicants";
import { listJobs } from "@/company/jobs";
import { NotAllowed, type Member } from "@/company/roles";
import { changeMember, findMember } from "@/company/team";
import { discreetly } from "@/db/errors";
import {
  applicationEvents,
  applications,
  companies,
  emails,
  files,
  jobManagers,
  jobs,
  members,
  users,
  type Role,
} from "@/db/schema";
import { unseal } from "@/email/seal";
import { emptyTables, freshDatabase } from "../databases";
import { pdf, testVirus } from "../files";

let { db, pool } = {} as Awaited<ReturnType<typeof freshDatabase>>;
let kept: Map<string, Buffer>;
let store: Store;

const cv = (bytes = pdf) => ({
  name: "cv.pdf",
  type: "application/pdf",
  bytes,
});
const ama = {
  name: "Ama Example",
  email: "ama@example.com",
  phone: null,
  answers: [{ question: "Why us?", answer: "The work" }],
};
const about = {
  industry: "Food",
  tagline: "Bread",
  about: "Bread",
  teamSize: "4",
  city: "Leeds",
  country: "GB",
};
const send = (values: Partial<typeof ama> = {}, bytes = pdf, slug = "baker") =>
  apply(db, store, slug, { ...ama, ...values }, cv(bytes));
const all = () =>
  db.select().from(applications).orderBy(applications.createdAt);
const only = async () => (await all())[0]!;
const file = async () => (await db.select().from(files))[0]!;
const kinds = async () =>
  (await db.select().from(emails).orderBy(emails.createdAt)).map(
    ({ kind }) => kind,
  );
async function work(scan: Scan | null = standIn) {
  while (await doNextFile(db, store, scan));
}
const makeDue = () => db.update(files).set({ nextTryAt: sql`now()` });

beforeAll(async () => {
  ({ db, pool } = await freshDatabase("plainrole_apply"));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
beforeEach(async () => {
  await emptyTables(db);
  kept = new Map();
  store = {
    put: async (id, bytes) => void kept.set(id, bytes),
    get: async (id) => kept.get(id) ?? null,
    remove: async (id) => void kept.delete(id),
  };
  const [company] = await db
    .insert(companies)
    .values({
      name: "Larkmoor",
      slug: "larkmoor",
      standing: "approved",
      ...about,
    })
    .returning();
  await db.insert(jobs).values({
    companyId: company!.id,
    slug: "baker",
    status: "open",
    title: "Baker",
    questions: ["Why us?"],
    payMin: 1300,
    payMax: 1400,
    currency: "GBP",
    payPeriod: "hour",
    kind: "hospitality",
    workplace: "on_site",
    city: "Leeds",
    country: "GB",
    hours: "full_time",
    closesOn: new Date(Date.now() + 9 * 86_400_000).toISOString().slice(0, 10),
    publishedAt: sql`now() - interval '1 day'`,
  });
});
afterAll(() => pool.end());

describe("applying", () => {
  it("counts only after the emailed link is confirmed", async () => {
    expect(await send()).toBe("sent");
    const { id } = await only();
    expect(await only()).toMatchObject({
      confirmedAt: null,
      jobTitle: "Baker",
      answers: ama.answers,
    });
    // No scan yet: it costs money, and the applicant may not be real.
    const scan = vi.fn(standIn);
    await work(scan);
    expect(scan).not.toHaveBeenCalled();

    const [email] = await db.select().from(emails);
    const { text } = JSON.parse(unseal(email!.id, email!.sealed!));
    expect(readLink(text.match(/application\/(\S+)/)[1])).toBe(id);

    expect(await confirmApplication(db, id)).toBe("confirmed");
    // Pressing the button twice is harmless.
    expect(await confirmApplication(db, id)).toBe("confirmed");
    await work(scan);
    expect(scan).toHaveBeenCalledTimes(1);
    expect(await getApplication(db, id)).toMatchObject({
      fileStatus: "clean",
      fileName: "cv.pdf",
      company: "Larkmoor",
    });
    expect(await kinds()).toEqual([
      "confirm_application",
      "application_received",
    ]);
  });

  it("stops at the closing date, even on an old page", async () => {
    await db.update(jobs).set({ closesOn: "2020-01-01" });
    expect(await send()).toBe("closed");
    expect(await send({}, pdf, "no-such-job")).toBe("closed");
    expect(await all()).toEqual([]);
    expect(await kinds()).toEqual([]);
    await work();
    expect(kept.size).toBe(0);
  });

  it("can still be confirmed after the job closes", async () => {
    await send();
    await db.update(jobs).set({ status: "closed" });
    expect(await confirmApplication(db, (await only()).id)).toBe("confirmed");
  });

  it("notices that the questions changed", async () => {
    await db.update(jobs).set({ questions: ["Why now?"] });
    expect(await send()).toBe("questions changed");
    await work();
    expect(kept.size).toBe(0);
  });

  it("keeps the title and answers as they were", async () => {
    await send();
    await db.update(jobs).set({ title: "Chef", questions: [] });
    expect(await only()).toMatchObject({
      jobTitle: "Baker",
      answers: ama.answers,
    });
  });
});

describe("applying twice", () => {
  it("gives the same answer, but a different email", async () => {
    await send();
    const { id } = await only();
    await confirmApplication(db, id);
    expect(await send({ name: "Somebody else" })).toBe("sent");
    expect(await all()).toHaveLength(1);
    expect((await only()).name).toBe("Ama Example");
    expect((await kinds()).at(-1)).toBe("already_applied");
    await work();
    expect(kept.size).toBe(1);
  });

  it("before confirming, keeps only the one that is confirmed", async () => {
    // A stranger uses the address first. It must not block the owner.
    await send({ name: "Stranger" });
    await send();
    const [stranger, own] = await all();
    expect(await confirmApplication(db, own!.id)).toBe("confirmed");
    expect((await all()).map(({ name }) => name)).toEqual(["Ama Example"]);
    expect(await confirmApplication(db, stranger!.id)).toBe("missing");
    await work();
    expect(kept.size).toBe(1);
  });

  it("cannot win by confirming both at the same moment", async () => {
    await send();
    await send();
    const ids = (await all()).map(({ id }) => id);
    const results = await Promise.all(
      ids.map((id) => confirmApplication(db, id)),
    );
    expect(results.filter((result) => result === "confirmed")).toHaveLength(1);
    expect((await all()).filter(({ confirmedAt }) => confirmedAt)).toHaveLength(
      1,
    );
  });
});

it("an application nobody confirms is gone after a day, with its CV", async () => {
  await send();
  await send({ email: "new@example.com" });
  const { id } = await only();
  await db
    .update(applications)
    .set({ createdAt: sql`now() - interval '25 hours'` })
    .where(eq(applications.id, id));
  expect(await getApplication(db, id)).toBeNull();
  expect(await confirmApplication(db, id)).toBe("missing");
  await deleteUnconfirmed(db);
  await work();
  expect((await all()).map(({ email }) => email)).toEqual(["new@example.com"]);
  expect(kept.size).toBe(1);
  expect(await db.$count(files)).toBe(1);
});

describe("a harmful CV", () => {
  it("is deleted, and the applicant can send another", async () => {
    await send({}, testVirus);
    const { id } = await only();
    await confirmApplication(db, id);
    await work();
    expect(kept.size).toBe(0);
    expect(await db.$count(files)).toBe(0);
    expect((await kinds()).at(-1)).toBe("cv_refused");
    expect(await getApplication(db, id)).toMatchObject({ fileStatus: null });

    const both = await Promise.all([
      replaceCv(db, store, id, cv()),
      replaceCv(db, store, id, cv()),
    ]);
    expect(both.sort()).toEqual([false, true]);
    await work();
    expect(await getApplication(db, id)).toMatchObject({ fileStatus: "clean" });
    expect(kept.size).toBe(1);
  });

  it("cannot be swapped once a CV is in place", async () => {
    await send();
    const { id } = await only();
    expect(await replaceCv(db, store, id, cv())).toBe(false);
    await confirmApplication(db, id);
    expect(await replaceCv(db, store, id, cv())).toBe(false);
    await work();
    expect(kept.size).toBe(1);
  });
});

describe("when something goes wrong", () => {
  it("a broken scanner never makes a CV clean", async () => {
    await send();
    await confirmApplication(db, (await only()).id);
    await work(async () => {
      throw new Error("The scanner answered 500");
    });
    expect((await file()).status).toBe("checking");
    const wait = (await nextFileDue(db))!;
    expect(wait).toBeGreaterThan(20_000);
    expect(wait).toBeLessThanOrEqual(30_000);
    await makeDue();
    await work(null);
    expect((await file()).status).toBe("checking");
    await makeDue();
    await work();
    expect((await file()).status).toBe("clean");
  });

  it("a failed upload leaves nothing behind", async () => {
    // The file arrived, but the answer was lost on the way back.
    const real = store.put;
    store.put = async (...given) => {
      await real(...given);
      throw new Error("Storage answered 500 to PUT");
    };
    await expect(send()).rejects.toThrow("500");
    expect(await all()).toEqual([]);
    // Not at once, because an upload that is still going looks the same.
    await work();
    expect(kept.size).toBe(1);
    await makeDue();
    await work();
    expect(kept.size).toBe(0);
    expect(await db.$count(files)).toBe(0);
  });

  it("remembers a file until storage says it is gone", async () => {
    await keepFile(db, store, cv());
    await makeDue();
    const real = store.remove;
    store.remove = async () => {
      throw new Error("Storage answered 503 to DELETE");
    };
    await work();
    expect(await db.$count(files)).toBe(1);
    store.remove = real;
    await makeDue();
    await work();
    expect(await db.$count(files)).toBe(0);
    expect(kept.size).toBe(0);
  });

  it("each file is scanned once, even with four servers", async () => {
    for (let n = 0; n < 12; n++) await send({ email: `p${n}@example.com` });
    for (const { id } of await all()) await confirmApplication(db, id);
    const scan = vi.fn(standIn);
    await Promise.all([1, 2, 3, 4].map(() => work(scan)));
    expect(scan).toHaveBeenCalledTimes(12);
  });
});

it("one address gets at most 15 of these emails in an hour", async () => {
  for (let n = 0; n < 15; n++) expect(await send()).toBe("sent");
  expect(await send()).toBe("too many");
  expect(await all()).toHaveLength(15);
});

it("a failed query does not repeat personal details", async () => {
  const failing = discreetly(
    db
      .insert(applications)
      .values({
        ...ama,
        email: "Ama@Example.com",
        jobTitle: "Baker",
        jobId: crypto.randomUUID(),
        companyId: crypto.randomUUID(),
      })
      .then(),
  );
  await expect(failing).rejects.toThrow("applications_lower_email");
  await failing.catch((error) => {
    expect(`${error.stack}${JSON.stringify(error)}${error.cause}`).not.toMatch(
      /ama/i,
    );
  });
});

describe("reviewing", () => {
  let owner: Member, recruiter: Member, manager: Member, stranger: Member;
  let id: string, jobId: string;

  const join = async (name: string, companyId: string, role: Role) => {
    const [user] = await db
      .insert(users)
      .values({ name, email: `${name.toLowerCase()}@example.com` })
      .returning();
    await db.insert(members).values({ userId: user!.id, companyId, role });
    return (await findMember(db, user!.id))!;
  };
  const choose = () =>
    db
      .insert(jobManagers)
      .values({ jobId, userId: manager.userId, companyId: owner.companyId });
  const history = async () =>
    (await getApplicant(db, owner, id))!.history.map(
      ({ kind, userName }) => `${userName} ${kind}`,
    );

  beforeEach(async () => {
    await send();
    ({ id, jobId } = await only());
    await confirmApplication(db, id);
    await work();
    const { companyId } = await only();
    owner = await join("Olive", companyId, "owner");
    recruiter = await join("Rita", companyId, "recruiter");
    manager = await join("Max", companyId, "hiring_manager");
    const [other] = await db
      .insert(companies)
      .values({ name: "Other", slug: "other", ...about })
      .returning();
    stranger = await join("Sam", other!.id, "owner");
  });

  /** Everything a member can try. Each entry is true when it worked. */
  const tries = async (member: Member) => ({
    list: (await listApplicants(db, member, jobId, "new")).length > 0,
    count: (await countSteps(db, member, jobId)).new === 1,
    open: (await getApplicant(db, member, id)) !== null,
    note: await addNote(db, member, id, "Good"),
    cv: typeof (await openCv(db, store, member, id)) === "object",
  });
  const everything = {
    list: true,
    count: true,
    open: true,
    note: true,
    cv: true,
  };
  const nothing = {
    list: false,
    count: false,
    open: false,
    note: false,
    cv: false,
  };

  it("is only for the company, and for managers chosen for the job", async () => {
    expect(await tries(owner)).toEqual(everything);
    expect(await tries(recruiter)).toEqual(everything);
    expect(await tries(stranger)).toEqual(nothing);
    expect(await tries(manager)).toEqual(nothing);
    await choose();
    expect(await tries(manager)).toEqual(everything);
    await db.delete(jobManagers);
    expect(await tries(manager)).toEqual(nothing);
  });

  it("ends when somebody is removed from the team", async () => {
    await choose();
    await changeMember(db, owner, manager.userId, null);
    expect(await findMember(db, manager.userId)).toBeNull();
    expect(await tries(manager)).toEqual(nothing);
  });

  it("hides applications that are not confirmed", async () => {
    await db.update(applications).set({ confirmedAt: null });
    expect(await tries(owner)).toEqual(nothing);
    expect((await listJobs(db, owner))[0]!.newApplicants).toBe(0);
  });

  it("takes any text as an id", async () => {
    for (const bad of ["", "x", "' or 1=1", crypto.randomUUID()]) {
      expect(await getApplicant(db, owner, bad)).toBeNull();
      expect(await openCv(db, store, owner, bad)).toBe("missing");
      expect(await addNote(db, owner, bad, "x")).toBe(false);
      expect(await removeNote(db, owner, bad)).toBe(false);
      expect(await listApplicants(db, owner, bad, "new")).toEqual([]);
      expect(await moveApplicant(db, owner, bad, "new", "call")).toEqual({
        result: "missing",
      });
    }
  });

  it("counts new applicants for each job separately", async () => {
    const [{ id: _, closesAt, ...job }] = (await db.select().from(jobs)) as [
      typeof jobs.$inferSelect,
    ];
    const { search, ...rest } = job;
    await db.insert(jobs).values({ ...rest, slug: "chef", title: "Chef" });
    const found = async (member: Member) =>
      Object.fromEntries(
        (await listJobs(db, member)).map((one) => [
          one.title,
          one.newApplicants,
        ]),
      );
    expect(await found(owner)).toEqual({ Baker: 1, Chef: 0 });
    expect(await found(manager)).toEqual({});
    await moveApplicant(db, owner, id, "new", "call");
    expect(await found(owner)).toEqual({ Baker: 0, Chef: 0 });
  });

  it("lets recruiters move people, but not hiring managers", async () => {
    await choose();
    await expect(moveApplicant(db, manager, id, "new", "call")).rejects.toThrow(
      NotAllowed,
    );
    expect(await moveApplicant(db, stranger, id, "new", "call")).toEqual({
      result: "missing",
    });
    expect(await moveApplicant(db, recruiter, id, "new", "call")).toEqual({
      result: "moved",
    });
    expect((await getApplicant(db, owner, id))!.step).toBe("call");
    expect(await history()).toEqual(["Rita moved"]);
  });

  it("lets only one of two people win", async () => {
    const results = await Promise.all([
      moveApplicant(db, owner, id, "new", "interview"),
      moveApplicant(db, recruiter, id, "new", "turned_down"),
    ]);
    expect(results.map(({ result }) => result).sort()).toEqual([
      "changed",
      "moved",
    ]);
    expect(await history()).toHaveLength(1);
    // Pressing the same button twice records one move.
    const { step } = (await getApplicant(db, owner, id))!;
    await moveApplicant(db, owner, id, "new", step);
    expect(await history()).toHaveLength(1);
  });

  it("shows the applicant a move after half an hour", async () => {
    const shown = async () => (await getApplication(db, id))!.step;
    const later = (minutes: number) =>
      db.update(applicationEvents).set({
        createdAt: sql`${applicationEvents.createdAt}
          - make_interval(mins => ${minutes})`,
      });
    await moveApplicant(db, owner, id, "new", "interview");
    expect(await shown()).toBe("new");
    await later(29);
    expect(await shown()).toBe("new");
    await later(2);
    expect(await shown()).toBe("interview");
    // A slip that is put right in time is never seen.
    await moveApplicant(db, owner, id, "interview", "turned_down");
    expect(await shown()).toBe("interview");
    await moveApplicant(db, owner, id, "turned_down", "interview");
    await later(31);
    expect(await shown()).toBe("interview");
  });

  it("lets only the writer remove a note, and nobody a record", async () => {
    await addNote(db, recruiter, id, "Knows bread");
    await openCv(db, store, recruiter, id);
    await moveApplicant(db, recruiter, id, "new", "call");
    const events = await db.select().from(applicationEvents);
    for (const event of events)
      expect(await removeNote(db, owner, event.id)).toBe(false);
    for (const event of events)
      expect(await removeNote(db, recruiter, event.id)).toBe(
        event.kind === "note",
      );
    expect((await history()).sort()).toEqual(["Rita moved", "Rita opened_cv"]);
  });

  it("hands over only a clean CV, and records it", async () => {
    expect(await openCv(db, store, recruiter, id)).toMatchObject({
      name: "cv.pdf",
      bytes: pdf,
    });
    expect(await history()).toEqual(["Rita opened_cv"]);
    for (const status of ["checking", "uploaded"] as const) {
      await db.update(files).set({ status });
      expect(await openCv(db, store, recruiter, id)).toBe("missing");
    }
    expect(await history()).toHaveLength(1);
  });

  it("records nothing when storage has a problem", async () => {
    const broken = {
      ...store,
      get: async () => Promise.reject(new Error("Storage answered 500")),
    };
    expect(await openCv(db, broken, recruiter, id)).toBe("unavailable");
    kept.clear();
    expect(await openCv(db, store, recruiter, id)).toBe("unavailable");
    expect(await history()).toEqual([]);
  });

  it("refuses when access ends while the file is on its way", async () => {
    await choose();
    const slow = {
      ...store,
      get: async (file: string) => {
        await db.delete(jobManagers);
        return store.get(file);
      },
    };
    expect(await openCv(db, slow, manager, id)).toBe("missing");
    expect(await history()).toEqual([]);
  });

  it("keeps the record when an account is deleted", async () => {
    await openCv(db, store, recruiter, id);
    await db.delete(users).where(eq(users.id, recruiter.userId));
    expect(await history()).toEqual(["Rita opened_cv"]);
  });
});
