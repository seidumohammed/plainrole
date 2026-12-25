import {
  and,
  asc,
  eq,
  inArray,
  lt,
  lte,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import type { Database } from "@/db/client";
import { newestFirst } from "@/db/queries";
import { jobs, jobSources } from "@/db/schema";
import { startWorker } from "@/lib/worker";
import { readJob, type OutsideJob, type Source } from "./himalayas";

/** Enough to be useful, and few enough to check every one each day. */
const MOST = 1500;
const HOURS_BETWEEN = 20;
/** A server that stops halfway frees its turn after this. */
const TURN_MINUTES = 5;
/** A job nobody has confirmed for this long is not shown any more. */
const DAYS_UNCONFIRMED = 3;

const soon = sql`now() + make_interval(mins => ${TURN_MINUTES}::int)`;

async function save(db: Database, found: OutsideJob[]) {
  // The same job can be on one page twice, and one insert may name it once.
  const rows = [...new Map(found.map((job) => [job.sourceId, job])).values()];
  if (rows.length === 0) return;
  const changing = [
    "applyUrl",
    "employer",
    "description",
    "title",
    "summary",
    "kind",
    "hours",
    "contract",
    "level",
    "payMin",
    "payMax",
    "currency",
    "payPeriod",
    "workplace",
    "remoteCountries",
    "closesOn",
  ] as const;
  await db
    .insert(jobs)
    .values(rows.map((job) => ({ ...job, checkedAt: sql`now()` })))
    .onConflictDoUpdate({
      target: [jobs.source, jobs.sourceId],
      // The first publishing time stays, so an old job cannot look new again.
      set: {
        ...Object.fromEntries(
          changing.map((name) => [
            name,
            sql`excluded.${sql.identifier(jobs[name].name)}`,
          ]),
        ),
        checkedAt: sql`now()`,
      },
    });
}

/** Brings the jobs of one source up to date. False when it is not due yet. */
export async function refresh(db: Database, source: Source): Promise<boolean> {
  const { name } = source;
  const own = eq(jobSources.name, name);
  await db.insert(jobSources).values({ name }).onConflictDoNothing();
  // Only one server gets the turn, even if several start together.
  const [turn] = await db
    .update(jobSources)
    .set({ nextTryAt: soon, attempts: sql`${jobSources.attempts} + 1` })
    .where(and(own, lte(jobSources.nextTryAt, sql`now()`)))
    .returning({
      attempts: jobSources.attempts,
      startedAt: sql<string>`now()`,
    });
  if (!turn) return false;
  const keepTurn = () =>
    db.update(jobSources).set({ nextTryAt: soon }).where(own);
  const mine = eq(jobs.source, name);

  try {
    await db
      .delete(jobs)
      .where(
        and(
          mine,
          or(
            lte(jobs.closesAt, sql`now()`),
            lt(
              jobs.checkedAt,
              sql`now() - make_interval(days => ${DAYS_UNCONFIRMED}::int)`,
            ),
          ),
        ),
      );
    // Saved page by page. If the server stops, nothing done so far is lost.
    for await (const page of source.pages()) {
      const now = new Date();
      await save(
        db,
        page.map((raw) => readJob(raw, now)).filter((job) => job !== null),
      );
      await keepTurn();
    }
    // Jobs open to everybody first, then the newest.
    const kept = db
      .select({ id: jobs.id })
      .from(jobs)
      .where(mine)
      .orderBy(
        sql`${jobs.workplace}::text = 'remote_worldwide' desc`,
        ...newestFirst,
      )
      .limit(MOST);
    await db.delete(jobs).where(and(mine, notInArray(jobs.id, kept)));

    // The rest did not appear this time. Ask about each one.
    const unseen = await db
      .select({ sourceId: jobs.sourceId })
      .from(jobs)
      .where(and(mine, lt(jobs.checkedAt, sql`${turn.startedAt}::timestamptz`)))
      .orderBy(asc(jobs.checkedAt));
    for (const { sourceId } of unseen) {
      const job = readJob(await source.check(sourceId!), new Date());
      if (job) await save(db, [job]);
      else
        await db
          .delete(jobs)
          .where(and(mine, inArray(jobs.sourceId, [sourceId!])));
      await keepTurn();
    }
    await db
      .update(jobSources)
      .set({
        attempts: 0,
        finishedAt: sql`now()`,
        nextTryAt: sql`now() + make_interval(hours => ${HOURS_BETWEEN}::int)`,
      })
      .where(own);
    console.log(`Jobs from ${name}: ${await db.$count(jobs, mine)}`);
    return true;
  } catch (error) {
    // 15 minutes, then longer each time, up to 4 hours.
    const minutes = Math.min(15 * 2 ** (turn.attempts - 1), 240);
    await db
      .update(jobSources)
      .set({ nextTryAt: sql`now() + make_interval(mins => ${minutes}::int)` })
      .where(own);
    throw error;
  }
}

export async function nextRefreshDue(db: Database, source: Source) {
  const [row] = await db
    .select({
      wait: sql<number>`greatest(0, extract(epoch from
        ${jobSources.nextTryAt} - now()) * 1000)::float`,
    })
    .from(jobSources)
    .where(eq(jobSources.name, source.name));
  return row?.wait ?? 0;
}

export const startSource = (db: Database, source: Source) =>
  startWorker(`${source.name} jobs`, {
    doNext: () => refresh(db, source),
    nextDue: () => nextRefreshDue(db, source),
    cleanUp: async () => {},
    cleanEvery: Infinity,
  });
