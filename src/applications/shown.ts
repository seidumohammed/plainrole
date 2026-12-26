/**
 * What the applicant may see. The company can take a move or a time back for
 * half an hour. One that did not last that long is never shown at all, so a
 * slip that is put right in time leaves no trace.
 */
import { and, desc, eq, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { appointments, type Step } from "@/db/schema";
import { MINUTES_BEFORE_SHOWN } from "./steps";

type Reads = Pick<Database, "select">;

const wait = sql`make_interval(mins => ${MINUTES_BEFORE_SHOWN})`;

/** For a query that reads "applications" together with another table. */
export const stepShown = sql<Step>`coalesce((
  select to_step from (
    select to_step, created_at,
      lead(created_at) over (order by created_at, id) as next_move
    from application_events
    where application_id = "applications"."id" and kind = 'moved'
  ) as moves
  where created_at <= now() - ${wait}
    and (next_move is null or next_move - created_at >= ${wait})
  order by created_at desc limit 1), 'new')`;

const lastedLongEnough = sql`${appointments.createdAt} <= now() - ${wait}
  and coalesce(${appointments.endedAt} - ${appointments.createdAt} >= ${wait},
    true)`;

/** The newest time the applicant was told of, even if it has ended since. */
export async function timeTold(db: Reads, applicationId: string, step: Step) {
  const [found] = await db
    .select()
    .from(appointments)
    .where(
      and(
        eq(appointments.applicationId, applicationId),
        eq(appointments.step, step),
        lastedLongEnough,
      ),
    )
    .orderBy(desc(appointments.createdAt))
    .limit(1);
  return found ?? null;
}

/** The time on the applicant's own page. */
export async function timeShown(db: Reads, applicationId: string, step: Step) {
  const [found] = await db
    .select()
    .from(appointments)
    .where(
      and(
        eq(appointments.applicationId, applicationId),
        eq(appointments.step, step),
        lastedLongEnough,
        sql`coalesce(${appointments.endedAt} > now() - ${wait}, true)`,
        sql`${appointments.startsAt} > now() - interval '1 day'`,
      ),
    )
    .orderBy(desc(appointments.createdAt))
    .limit(1);
  return found ?? null;
}
