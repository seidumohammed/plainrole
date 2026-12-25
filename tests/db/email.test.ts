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
import type { Database } from "@/db/client";
import { companies, emails, members, users } from "@/db/schema";
import {
  addEmail,
  cancelEmail,
  claimEmail,
  cleanUp,
  finishEmail,
  nextDue,
  tryLater,
} from "@/email/outbox";
import type { Result, Send } from "@/email/send";
import { sendNext, startWorker, wakeWorker } from "@/email/worker";
import { emptyTables, freshDatabase } from "../databases";

let { db, pool } = {} as Awaited<ReturnType<typeof freshDatabase>>;
const secretLink = "https://plainrole.example/reset-password?token=abc";
const message = { subject: "Hello", text: secretLink, html: "<p>Hi</p>" };
const add = (to = "a@example.com", work: Parameters<typeof addEmail>[0] = db) =>
  addEmail(work, "reset_password", to, message);
const only = async () => (await db.select().from(emails))[0]!;

/** Remembers what it was given, and answers as told. */
function pretend(answer: Result = { done: true }) {
  const sent: { id: string; to: string; text: string }[] = [];
  const send: Send = async (id, to, { text }) => {
    sent.push({ id, to, text });
    return answer;
  };
  return { sent, send };
}
const makeDue = () => db.update(emails).set({ nextTryAt: sql`now()` });
async function sendAll(send: Send) {
  while (await sendNext(db, send));
}

beforeAll(async () => {
  ({ db, pool } = await freshDatabase("plainrole_email"));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
beforeEach(() => emptyTables(db));
afterAll(() => pool.end());

describe("a waiting email", () => {
  it("is kept only if the change that caused it is", async () => {
    await expect(
      db.transaction(async (tx) => {
        await add("a@example.com", tx);
        throw new Error("the change failed");
      }),
    ).rejects.toThrow("the change failed");
    expect(await db.$count(emails)).toBe(0);
  });

  it("is locked in the database, and wiped once sent", async () => {
    await add();
    const whole = JSON.stringify(
      (await db.execute(sql`select * from emails`)).rows,
    );
    expect(whole).not.toContain("token");
    const { sent, send } = pretend();
    await sendAll(send);
    expect(sent).toEqual([
      expect.objectContaining({ to: "a@example.com", text: secretLink }),
    ]);
    expect(await only()).toMatchObject({ status: "sent", sealed: null });
  });

  it("goes out once, even with four servers sending", async () => {
    for (let n = 0; n < 24; n++) await add(`person${n}@example.com`);
    const { sent, send } = pretend();
    await Promise.all([1, 2, 3, 4].map(() => sendAll(send)));
    expect(sent).toHaveLength(24);
    expect(new Set(sent.map(({ to }) => to)).size).toBe(24);
  });

  it("can be stopped until it goes", async () => {
    const id = (await add())!;
    await cancelEmail(db, id);
    const { sent, send } = pretend();
    await sendAll(send);
    expect(sent).toEqual([]);
    expect(await only()).toMatchObject({ status: "cancelled", sealed: null });
  });
});

describe("when something goes wrong", () => {
  it("a crash after sending leads to a repeat with the same id", async () => {
    await add();
    // The server takes the email, hands it over, and stops before saying so.
    const taken = (await claimEmail(db))!;
    expect(await claimEmail(db)).toBeNull();
    expect(await nextDue(db)).toBeGreaterThan(60_000);
    await makeDue();
    const { sent, send } = pretend();
    await sendAll(send);
    expect(sent.map(({ id }) => id)).toEqual([taken.id]);
  });

  it("tries again later, then stops when it is too late", async () => {
    await add();
    const broken = pretend({ done: false, again: true, problem: "busy" });
    await sendAll(broken.send);
    expect(broken.sent).toHaveLength(1);
    expect(await only()).toMatchObject({ status: "waiting", problem: "busy" });
    const wait = (await nextDue(db))!;
    expect(wait).toBeGreaterThan(20_000);
    expect(wait).toBeLessThanOrEqual(30_000);
    await db
      .update(emails)
      .set({ nextTryAt: sql`now()`, giveUpAt: sql`now()` });
    await sendAll(broken.send);
    expect(broken.sent).toHaveLength(1);
    expect(await only()).toMatchObject({ status: "failed", sealed: null });
  });

  it("waits as long as the provider asks", async () => {
    await add();
    const { send } = pretend({
      done: false,
      again: true,
      problem: "too many",
      waitSeconds: 900,
    });
    await sendAll(send);
    expect(await nextDue(db)).toBeGreaterThan(890_000);
  });

  it("stops at once when the email can never be sent", async () => {
    await add();
    await sendAll(pretend({ done: false, again: false, problem: "no" }).send);
    expect(await only()).toMatchObject({ status: "failed", problem: "no" });
  });

  it("a slow answer cannot undo a later try", async () => {
    await add();
    const slow = (await claimEmail(db))!;
    await makeDue();
    const later = (await claimEmail(db))!;
    await tryLater(db, slow, "slow failure", 6000);
    expect(await nextDue(db)).toBeLessThan(121_000);
    await finishEmail(db, later.id, "sent");
    await finishEmail(db, slow.id, "failed", "slow failure");
    expect(await only()).toMatchObject({ status: "sent", problem: null });
  });

  it("a changed secret fails one email and does not block the rest", async () => {
    await add("old@example.com");
    await db.update(emails).set({ sealed: "AAAA" });
    await add("new@example.com");
    const { sent, send } = pretend();
    await sendAll(send);
    expect(sent.map(({ to }) => to)).toEqual(["new@example.com"]);
  });
});

it("nobody is sent more than five of a kind in an hour", async () => {
  for (let n = 0; n < 5; n++) expect(await add()).not.toBeNull();
  expect(await add()).toBeNull();
  expect(await add("b@example.com")).not.toBeNull();
  expect(
    await addEmail(db, "password_changed", "a@example.com", message),
  ).not.toBeNull();
  await db
    .update(emails)
    .set({ createdAt: sql`now() - interval '61 minutes'` })
    .where(eq(emails.recipient, "a@example.com"));
  expect(await add()).not.toBeNull();
});

it("old records and unconfirmed accounts are deleted, others stay", async () => {
  const old = sql`now() - interval '31 days'`;
  await add("sent@example.com");
  await sendAll(pretend().send);
  await db.update(emails).set({ finishedAt: old });
  await add("waiting@example.com");
  const person = (name: string, emailVerified: boolean, createdAt = old) => ({
    name,
    email: `${name}@example.com`,
    emailVerified,
    createdAt,
  });
  await db
    .insert(users)
    .values([
      person("never", false),
      person("confirmed", true),
      person("new", false, sql`now()`),
    ]);
  const [member] = await db
    .insert(users)
    .values(person("member", false))
    .returning();
  const [company] = await db
    .insert(companies)
    .values({
      name: "Larkmoor",
      slug: "larkmoor",
      industry: "Accounting",
      tagline: "Books",
      about: "Books",
      teamSize: "4",
      city: "Leeds",
      country: "GB",
    })
    .returning();
  await db
    .insert(members)
    .values({ userId: member!.id, companyId: company!.id, role: "owner" });
  await cleanUp(db);
  expect(
    (await db.select().from(users)).map(({ name }) => name).sort(),
  ).toEqual(["confirmed", "member", "new"]);
  expect((await only()).recipient).toBe("waiting@example.com");
});

it("the worker sends what is waiting, wakes for more, and survives trouble", async () => {
  await add("before@example.com");
  const { sent, send } = pretend();
  let broken = false;
  // Stands for the database being away for a moment.
  const shaky = new Proxy(db, {
    get(target, name, self) {
      if (broken && name === "update") throw new Error("database away");
      return Reflect.get(target, name, self);
    },
  }) as Database;
  startWorker(shaky, send);
  await vi.waitFor(() => expect(sent).toHaveLength(1));
  broken = true;
  await add("during@example.com");
  wakeWorker();
  await vi.waitFor(() =>
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining("will start again"),
      expect.anything(),
    ),
  );
  broken = false;
  wakeWorker();
  await vi.waitFor(() => expect(sent).toHaveLength(2));
  await vi.waitFor(async () => expect(await nextDue(db)).toBeNull());
});
