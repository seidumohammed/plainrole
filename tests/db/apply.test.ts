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
import { discreetly } from "@/db/errors";
import { applications, companies, emails, files, jobs } from "@/db/schema";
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
      industry: "Food",
      tagline: "Bread",
      about: "Bread",
      teamSize: "4",
      city: "Leeds",
      country: "GB",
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
