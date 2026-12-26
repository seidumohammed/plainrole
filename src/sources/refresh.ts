import {
  and,
  asc,
  eq,
  inArray,
  isNull,
  lt,
  lte,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import type { Database } from "@/db/client";
import { withoutDetails } from "@/db/errors";
import { newestFirst } from "@/db/queries";
import { jobRefreshes, jobs, jobSources } from "@/db/schema";
import { startWorker, wake } from "@/lib/worker";
import { sourceLabel } from "./names";
import type { OutsideJob, Source } from "./outside-job";

/** Enough to be useful, and few enough to check every one each day. */
const MOST = 1500;
const HOURS_BETWEEN = 20;
/** A server that stops halfway frees its turn after this. */
const TURN_MINUTES = 5;
/** A job nobody has confirmed for this long is not shown any more. */
const DAYS_UNCONFIRMED = 3;
const KEEP_RECORDS_DAYS = 90;

const soon = sql`now() + make_interval(mins => ${TURN_MINUTES}::int)`;

/**
 * The same job on another platform: same employer, same title, and at least one
 * country in common. "mine" and "other" are the two rows.
 */
const isTwin = sql`other.source is not null and other.source <> mine.source
  and lower(other.employer) = lower(mine.employer)
  and lower(other.title) = lower(mine.title)
  and ('remote_worldwide' in (mine.workplace::text, other.workplace::text)
    or mine.remote_countries && other.remote_countries)`;

/** Leaves out the jobs that another platform has brought us already. */
async function withoutTwins(db: Database, found: OutsideJob[]) {
  const values = found.map(
    (job) => sql`(${job.sourceId}::text, ${job.source}::text,
      ${job.employer}::text, ${job.title}::text, ${job.workplace}::text,
      ${sql.param(job.remoteCountries)}::text[])`,
  );
  const { rows } = await db.execute<{ source_id: string }>(sql`
    select mine.source_id from (values ${sql.join(values, sql`, `)})
      as mine(source_id, source, employer, title, workplace, remote_countries)
    where exists (select 1 from jobs as other where ${isTwin})`);
  const known = new Set(rows.map((row) => row.source_id));
  return found.filter((job) => !known.has(job.sourceId));
}

/** Returns how many of the jobs are new to us. */
async function save(db: Database, found: OutsideJob[]): Promise<number> {
  if (found.length === 0) return 0;
  // The same job can be on one page twice, and one insert may name it once.
  const once = [...new Map(found.map((job) => [job.sourceId, job])).values()];
  const rows = await withoutTwins(db, once);
  if (rows.length === 0) return 0;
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
    "city",
    "country",
    "remoteCountries",
    "closesOn",
  ] as const;
  const saved = await db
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
    })
    // PostgreSQL leaves xmax at 0 on a row that was inserted, not changed.
    .returning({ isNew: sql<boolean>`xmax = 0` });
  return saved.filter(({ isNew }) => isNew).length;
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
  const [{ id: round }] = (await db
    .insert(jobRefreshes)
    .values({ source: name })
    .returning({ id: jobRefreshes.id })) as [{ id: string }];
  let [added, removed] = [0, 0];
  const record = (values: Partial<typeof jobRefreshes.$inferInsert>) =>
    db
      .update(jobRefreshes)
      .set({ added, removed, finishedAt: sql`now()`, ...values })
      .where(eq(jobRefreshes.id, round));
  const remove = async (which: SQL | undefined) => {
    const gone = await db
      .delete(jobs)
      .where(and(mine, which))
      .returning({ id: jobs.id });
    removed += gone.length;
  };

  try {
    await remove(
      or(
        lte(jobs.closesAt, sql`now()`),
        lt(
          jobs.checkedAt,
          sql`now() - make_interval(days => ${DAYS_UNCONFIRMED}::int)`,
        ),
      ),
    );
    // Saved page by page. If the server stops, nothing done so far is lost.
    for await (const page of source.pages()) {
      const now = new Date();
      added += await save(
        db,
        page.map((raw) => source.read(raw, now)).filter((job) => job !== null),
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
      .limit(source.most ?? MOST);
    // A hidden job stays, or it would come back tomorrow without the mark.
    await remove(and(isNull(jobs.hiddenAt), notInArray(jobs.id, kept)));

    // The rest did not appear this time. Ask about each one.
    const unseen = await db
      .select({ sourceId: jobs.sourceId })
      .from(jobs)
      .where(and(mine, lt(jobs.checkedAt, sql`${turn.startedAt}::timestamptz`)))
      .orderBy(asc(jobs.checkedAt));
    for (let n = 0; n < unseen.length; n += source.checkSize) {
      const ids = unseen
        .slice(n, n + source.checkSize)
        .map(({ sourceId }) => sourceId!);
      const answers = await source.check(ids);
      const open: string[] = [];
      const closed: string[] = [];
      for (const [id, answer] of answers) {
        if (answer === "open") open.push(id);
        else {
          const job =
            answer === "closed" ? null : source.read(answer.job, new Date());
          if (job) added += await save(db, [job]);
          else closed.push(id);
        }
      }
      if (open.length)
        await db
          .update(jobs)
          .set({ checkedAt: sql`now()` })
          .where(and(mine, inArray(jobs.sourceId, open)));
      if (closed.length) await remove(inArray(jobs.sourceId, closed));
      await keepTurn();
    }
    // Two platforms can bring the same job at the same moment. The first stays.
    await remove(sql`${jobs.id} in (
      select mine.id from jobs as mine join jobs as other on ${isTwin}
      where mine.source = ${name}
        and (other.created_at, other.id) < (mine.created_at, mine.id))`);
    await db
      .update(jobSources)
      .set({
        attempts: 0,
        finishedAt: sql`now()`,
        nextTryAt: sql`now() + make_interval(hours => ${HOURS_BETWEEN}::int)`,
      })
      .where(own);
    const total = await db.$count(jobs, mine);
    await record({ total });
    await db
      .delete(jobRefreshes)
      .where(
        lt(
          jobRefreshes.startedAt,
          sql`now() - make_interval(days => ${KEEP_RECORDS_DAYS}::int)`,
        ),
      );
    console.log(
      `Jobs from ${name}: ${added} new, ${removed} gone, ${total} now`,
    );
    return true;
  } catch (error) {
    // 15 minutes, then longer each time, up to 4 hours.
    const minutes = Math.min(15 * 2 ** (turn.attempts - 1), 240);
    await db
      .update(jobSources)
      .set({ nextTryAt: sql`now() + make_interval(mins => ${minutes}::int)` })
      .where(own);
    const { message } = withoutDetails(error) as Error;
    await record({ problem: String(message).slice(0, 200) });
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

/** The platforms without a full round in the last day, or without any. */
export async function staleSources(db: Database, names: string[]) {
  if (names.length === 0) return [];
  const fresh = await db
    .select({ name: jobSources.name })
    .from(jobSources)
    .where(
      and(
        inArray(jobSources.name, names),
        // An hour more than a worker waits, so that a visit at the same time
        // every day finds one that is due.
        sql`${jobSources.finishedAt} > now() - interval '21 hours'`,
      ),
    );
  return names.filter((name) => !fresh.some((row) => row.name === name));
}

const workerName = (name: string) => `${sourceLabel(name)} jobs`;

/**
 * Starts a round now. False when one is running, or ended within the hour: the
 * platforms ask us not to come more often than that.
 */
export async function refreshNow(db: Database, name: string) {
  const [asked] = await db
    .update(jobSources)
    .set({ nextTryAt: sql`now()` })
    .where(
      and(
        eq(jobSources.name, name),
        sql`coalesce(${jobSources.finishedAt} < now() - interval '1 hour', true)`,
        // While a round runs, its next try is always this close.
        sql`not (${jobSources.attempts} > 0 and ${jobSources.nextTryAt} <= ${soon})`,
      ),
    )
    .returning({ name: jobSources.name });
  if (asked) wake(workerName(name));
  return !!asked;
}

export const startSource = (db: Database, source: Source) =>
  startWorker(workerName(source.name), {
    doNext: () => refresh(db, source),
    nextDue: () => nextRefreshDue(db, source),
    cleanUp: async () => {},
    cleanEvery: Infinity,
  });
