/**
 * Job alerts. Nobody gets one without pressing a button in an email sent to
 * that address. Stopping an alert deletes it, and the address with it.
 */
import { and, asc, count, eq, isNotNull, isNull, lt, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { alerts } from "@/db/schema";
import { findNewJobs, understandWords } from "@/db/search";
import { alertMessage, confirmAlertMessage } from "@/email/messages";
import { addEmail } from "@/email/outbox";
import { searchName } from "@/lib/describe";
import { jobsAddress, readFilters, type Filters } from "@/lib/filters";
import { siteUrl } from "@/lib/settings";
import { alertLinks } from "./links";

export const MOST_ALERTS = 10;
/** Jobs named in one email. The rest are counted. */
const MOST_JOBS = 10;
const HOURS_TO_CONFIRM = 24;
/** About when the email goes, in UTC. */
const HOUR_TO_SEND = 6;

export const FREQUENCIES = [1, 7] as const;

/** The search of an alert, without what makes no sense in one. */
export const alertSearch = (filters: Filters): Filters => ({
  ...filters,
  postedDays: null,
  sort: "newest",
});

export const filtersOf = (query: string): Filters => {
  const values: Record<string, string[]> = {};
  for (const [name, value] of new URLSearchParams(query))
    (values[name] ??= []).push(value);
  return readFilters(values);
};

/** Null when the search has nothing to narrow it. */
export function alertQuery(filters: Filters): string | null {
  const [, query] = jobsAddress(alertSearch(filters)).split("?");
  return query ?? null;
}

const nextAt = (
  days: number,
) => sql`(date_trunc('day', now() at time zone 'UTC')
  + make_interval(days => ${days}::int, hours => ${HOUR_TO_SEND}::int))
  at time zone 'UTC'`;

const rightNow = sql`date_trunc('milliseconds', now())`;

/**
 * Saves an alert that waits to be confirmed, and emails the link. The answer
 * to the visitor is the same whatever this finds, so nobody can learn whether
 * an address has alerts.
 */
export async function requestAlert(
  db: Database,
  email: string,
  query: string,
  everyDays: number,
) {
  const address = email.trim().toLowerCase();
  await db.transaction(async (tx) => {
    const id = crypto.randomUUID();
    await tx.insert(alerts).values({ id, email: address, query, everyDays });
    const added = await addEmail(
      tx,
      "confirm_alert",
      address,
      confirmAlertMessage(searchName(filtersOf(query)), alertLinks(id).page),
      { alertId: id },
    );
    if (!added) await tx.delete(alerts).where(eq(alerts.id, id));
  });
}

export async function getAlert(db: Database, id: string) {
  const [found] = await db
    .select()
    .from(alerts)
    .where(
      and(
        eq(alerts.id, id),
        sql`(${alerts.confirmedAt} is not null or ${alerts.createdAt}
          > now() - make_interval(hours => ${HOURS_TO_CONFIRM}::int))`,
      ),
    );
  return found ?? null;
}

export async function confirmAlert(
  db: Database,
  id: string,
): Promise<"confirmed" | "missing" | "too many"> {
  const found = await getAlert(db, id);
  if (!found) return "missing";
  if (found.confirmedAt) return "confirmed";
  const { email, query, everyDays } = found;
  return db.transaction(async (tx) => {
    // Two links pressed at once take turns, so the limit holds.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`alerts ${email}`}))`,
    );
    const [waiting] = await tx
      .select({ id: alerts.id })
      .from(alerts)
      .where(and(eq(alerts.id, id), isNull(alerts.confirmedAt)));
    if (!waiting) return "confirmed";
    const same = and(
      eq(alerts.email, email),
      eq(alerts.query, query),
      isNotNull(alerts.confirmedAt),
    );
    const [older] = await tx.select({ id: alerts.id }).from(alerts).where(same);
    // The same search again only changes how often it is sent. The older one
    // goes, so that the link in this email keeps working.
    if (!older) {
      const [{ total }] = (await tx
        .select({ total: count() })
        .from(alerts)
        .where(
          and(eq(alerts.email, email), isNotNull(alerts.confirmedAt)),
        )) as [{ total: number }];
      if (total >= MOST_ALERTS) return "too many";
    }
    if (older) await tx.delete(alerts).where(eq(alerts.id, older.id));
    await tx
      .update(alerts)
      .set({
        confirmedAt: sql`now()`,
        seenUntil: rightNow,
        nextAt: nextAt(everyDays),
      })
      .where(eq(alerts.id, id));
    return "confirmed";
  });
}

export async function stopAlert(db: Database, id: string) {
  await db.delete(alerts).where(eq(alerts.id, id));
}

/**
 * Looks at one alert that is due, and writes its email if there are new jobs.
 * False when none is due.
 */
export async function sendNextAlert(db: Database): Promise<boolean> {
  let taken: string | null = null;
  try {
    return await db.transaction(async (tx) => {
      // "skip locked" keeps two servers from sending the same one.
      const [alert] = await tx
        .select()
        .from(alerts)
        .where(sql`${alerts.nextAt} <= now()`)
        .orderBy(asc(alerts.nextAt))
        .limit(1)
        .for("update", { skipLocked: true });
      if (!alert) return false;
      taken = alert.id;
      const filters = filtersOf(alert.query);
      // Words are not corrected here. A new job may use the word as typed.
      const words = await understandWords(tx, filters.words, false);
      // A job being saved at this moment can carry an earlier time, so the
      // newest ten minutes wait for the next email.
      const { rows } = await tx.execute<{ until: string }>(sql`select
        to_char((now() - interval '10 minutes') at time zone 'UTC',
          'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as until`);
      const until = new Date(rows[0]!.until);
      const since = alert.seenUntil;
      const found = await findNewJobs(
        tx,
        filters,
        words,
        { since, until },
        MOST_JOBS,
      );
      if (found.total > 0) {
        const { page, stop } = alertLinks(alert.id);
        await addEmail(
          tx,
          "alert",
          alert.email,
          alertMessage(searchName(filters), found.jobs, found.total, {
            site: siteUrl(),
            all: `${siteUrl()}${jobsAddress(filters)}`,
            alert: page,
            stop,
          }),
          { alertId: alert.id },
        );
      }
      await tx
        .update(alerts)
        .set({
          seenUntil: until > since ? until : since,
          nextAt: nextAt(alert.everyDays),
        })
        .where(eq(alerts.id, alert.id));
      return true;
    });
  } catch (error) {
    // One alert that fails must not stop all the others.
    if (taken)
      await db
        .update(alerts)
        .set({ nextAt: sql`now() + interval '1 hour'` })
        .where(eq(alerts.id, taken));
    throw error;
  }
}

export async function nextAlertDue(db: Database): Promise<number | null> {
  const [row] = await db
    .select({
      wait: sql<
        number | null
      >`(extract(epoch from min(${alerts.nextAt}) - now()) * 1000)::float8`,
    })
    .from(alerts);
  return row!.wait === null ? null : Math.max(0, Math.ceil(row!.wait));
}

export async function deleteUnconfirmed(db: Database) {
  await db
    .delete(alerts)
    .where(
      and(
        isNull(alerts.confirmedAt),
        lt(
          alerts.createdAt,
          sql`now() - make_interval(hours => ${HOURS_TO_CONFIRM}::int)`,
        ),
      ),
    );
}
