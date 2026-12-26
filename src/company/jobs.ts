/**
 * Everything the company area does with jobs. Each function takes the signed-in
 * member first, and gets the company from there. No page or form can choose it.
 */
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  getTableColumns,
  inArray,
  isNotNull,
  ne,
  or,
  sql,
} from "drizzle-orm";
import type { Database } from "@/db/client";
import { isRunning } from "@/db/queries";
import {
  applications,
  companies,
  jobManagers,
  jobs,
  members,
  users,
  type Company,
  type Job,
} from "@/db/schema";
import type { JobValues } from "@/lib/job-form";
import { uniqueSlug } from "@/lib/slug";
import { isId } from "./errors";
import { insist, type Member } from "./roles";

/**
 * The only definition of the jobs a member can reach. A job of another company
 * and a job that does not exist give the same empty answer.
 */
function within(db: Database, member: Member) {
  const own = eq(jobs.companyId, member.companyId);
  if (member.role !== "hiring_manager") return own;
  return and(
    own,
    exists(
      db
        .select({ one: sql`1` })
        .from(jobManagers)
        .where(
          and(
            eq(jobManagers.jobId, jobs.id),
            eq(jobManagers.userId, member.userId),
          ),
        ),
    ),
  );
}

/** A job whose closing date has passed is closed, whatever its status says. */
const stage = sql<Job["status"]>`case
  when ${jobs.status} = 'open' and ${jobs.closesAt} <= now() then 'closed'
  else ${jobs.status} end`;
const canChange = or(eq(jobs.status, "draft"), isRunning);

/** So one company, or somebody in its account, cannot fill the site. */
const PUBLISHED_A_DAY = 20;

const { search, ...columns } = getTableColumns(jobs);

export function listJobs(db: Database, member: Member) {
  const waiting = db
    .select({ jobId: applications.jobId, total: count().as("total") })
    .from(applications)
    .where(
      and(
        eq(applications.companyId, member.companyId),
        eq(applications.step, "new"),
        isNotNull(applications.confirmedAt),
      ),
    )
    .groupBy(applications.jobId)
    .as("waiting");
  return (
    db
      .select({
        id: jobs.id,
        title: jobs.title,
        stage: stage.as("stage"),
        closesOn: jobs.closesOn,
        workplace: jobs.workplace,
        city: jobs.city,
        country: jobs.country,
        remoteCountries: jobs.remoteCountries,
        newApplicants: sql<number>`coalesce(${waiting.total}, 0)`.mapWith(
          Number,
        ),
      })
      .from(jobs)
      // Only the jobs this member can reach, so the counts stay within them.
      .leftJoin(waiting, eq(waiting.jobId, jobs.id))
      .where(within(db, member))
      .orderBy(
        sql`array_position(array['open', 'draft', 'closed'], (${stage})::text)`,
        desc(jobs.createdAt),
        asc(jobs.id),
      )
  );
}

export async function getJob(db: Database, member: Member, id: string) {
  if (!isId(id)) return null;
  const [found] = await db
    .select({ job: columns, stage, company: companies })
    .from(jobs)
    .innerJoin(companies, eq(companies.id, jobs.companyId))
    .where(and(eq(jobs.id, id), within(db, member)));
  return found ?? null;
}

/** A new job usually shares these with the last one the company wrote. */
export async function usualValues(db: Database, member: Member) {
  const [last] = await db
    .select({
      currency: jobs.currency,
      payPeriod: jobs.payPeriod,
      timeZone: jobs.timeZone,
      country: jobs.country,
      city: jobs.city,
    })
    .from(jobs)
    .where(within(db, member))
    .orderBy(desc(jobs.createdAt), asc(jobs.id))
    .limit(1);
  return last ?? null;
}

const publicParts = (job: Pick<Job, "slug">, member: Member) => ({
  jobSlug: job.slug,
  companySlug: member.companySlug,
});

export type Saved =
  | { result: "saved"; id: string; jobSlug: string; companySlug: string }
  | {
      result:
        "missing" | "closed" | "changed" | "company incomplete" | "too many";
    };

const companyIsComplete = (company: Company) =>
  [company.industry, company.tagline, company.about, company.teamSize].every(
    Boolean,
  );

/** Saves a new job, as a draft or already published. */
export async function addJob(
  db: Database,
  member: Member,
  values: JobValues,
  publish: boolean,
): Promise<Saved> {
  insist(member, "edit jobs");
  return db.transaction(async (tx) => {
    const [draft] = await tx
      .insert(jobs)
      .values({
        ...values,
        companyId: member.companyId,
        slug: uniqueSlug("draft"),
      })
      .returning({ id: jobs.id, slug: jobs.slug });
    if (!publish)
      return { result: "saved", id: draft!.id, ...publicParts(draft!, member) };
    const saved = await saveJob(tx, member, draft!.id, 1, values, true);
    // The form stays open with its words, so do not leave a copy behind.
    if (saved.result !== "saved")
      await tx.delete(jobs).where(eq(jobs.id, draft!.id));
    return saved;
  });
}

/**
 * Saves changes to a draft or an open job. `version` is the one the form was
 * filled from. If somebody saved in between, nothing is written.
 */
export async function saveJob(
  db: Pick<Database, "select" | "update">,
  member: Member,
  id: string,
  version: number,
  values: JobValues,
  publish: boolean,
): Promise<Saved> {
  insist(member, "edit jobs");
  if (!isId(id)) return { result: "missing" };
  const mine = and(eq(jobs.id, id), eq(jobs.companyId, member.companyId));
  if (publish) {
    const [company] = await db
      .select()
      .from(companies)
      .where(eq(companies.id, member.companyId));
    if (!company || !companyIsComplete(company))
      return { result: "company incomplete" };
    const [today] = await db
      .select({ total: count() })
      .from(jobs)
      .where(
        and(
          eq(jobs.companyId, member.companyId),
          ne(jobs.id, id),
          ne(jobs.status, "draft"),
          sql`${jobs.publishedAt} > now() - interval '1 day'`,
        ),
      );
    if (today!.total >= PUBLISHED_A_DAY) return { result: "too many" };
  }
  // The checks are part of the change itself, so nothing can slip between.
  const [saved] = await db
    .update(jobs)
    .set({
      ...values,
      version: sql`${jobs.version} + 1`,
      ...(publish && {
        status: "open" as const,
        // An open job keeps its address and its date.
        publishedAt: sql`coalesce(${jobs.publishedAt}, now())`,
        slug: sql`case when ${jobs.status} = 'draft'
          then ${uniqueSlug(values.title, member.companyName)}
          else ${jobs.slug} end`,
      }),
    })
    .where(
      and(
        mine,
        eq(jobs.version, version),
        // An open job must go through the checks for published jobs.
        publish ? canChange : eq(jobs.status, "draft"),
      ),
    )
    .returning({ id: jobs.id, slug: jobs.slug });
  if (saved)
    return { result: "saved", id: saved.id, ...publicParts(saved, member) };

  const [now] = await db.select({ stage }).from(jobs).where(mine);
  if (!now) return { result: "missing" };
  return { result: now.stage === "closed" ? "closed" : "changed" };
}

/** Closes an open job now. This cannot be undone. */
export async function closeJob(db: Database, member: Member, id: string) {
  insist(member, "edit jobs");
  if (!isId(id)) return null;
  const [closed] = await db
    .update(jobs)
    .set({ status: "closed", version: sql`${jobs.version} + 1` })
    .where(
      and(
        eq(jobs.id, id),
        eq(jobs.companyId, member.companyId),
        eq(jobs.status, "open"),
      ),
    )
    .returning({ slug: jobs.slug });
  return closed ? publicParts(closed, member) : null;
}

/** A new draft with the same words. The closing date is left for a person. */
export async function copyJob(db: Database, member: Member, id: string) {
  insist(member, "edit jobs");
  const found = await getJob(db, member, id);
  if (!found) return null;
  const { id: _, closesAt, createdAt, ...values } = found.job;
  const [copy] = await db
    .insert(jobs)
    .values({
      ...values,
      slug: uniqueSlug("draft"),
      status: "draft",
      version: 1,
      closesOn: null,
      publishedAt: null,
      hiddenAt: null,
    })
    .returning({ id: jobs.id });
  return copy!.id;
}

/** Only a draft can be deleted. A published job stays, as a closed one. */
export async function deleteDraft(db: Database, member: Member, id: string) {
  insist(member, "edit jobs");
  if (!isId(id)) return false;
  const gone = await db
    .delete(jobs)
    .where(
      and(
        eq(jobs.id, id),
        eq(jobs.companyId, member.companyId),
        eq(jobs.status, "draft"),
      ),
    )
    .returning({ id: jobs.id });
  return gone.length > 0;
}

/** The company's hiring managers, and which of them can see this job. */
export async function listManagers(db: Database, member: Member, id: string) {
  insist(member, "edit jobs");
  if (!isId(id)) return [];
  return db
    .select({
      userId: users.id,
      name: users.name,
      chosen: sql<boolean>`${jobManagers.jobId} is not null`,
    })
    .from(members)
    .innerJoin(users, eq(users.id, members.userId))
    .leftJoin(
      jobManagers,
      and(eq(jobManagers.userId, members.userId), eq(jobManagers.jobId, id)),
    )
    .where(
      and(
        eq(members.companyId, member.companyId),
        eq(members.role, "hiring_manager"),
      ),
    )
    .orderBy(asc(users.name), asc(users.id));
}

/** Replaces the hiring managers of a job with the ones given. */
export async function chooseManagers(
  db: Database,
  member: Member,
  id: string,
  userIds: string[],
) {
  insist(member, "edit jobs");
  if (!isId(id)) return false;
  return db.transaction(async (tx) => {
    // Locked, so two people choosing at once take turns.
    const [job] = await tx
      .select({ id: jobs.id })
      .from(jobs)
      .where(and(eq(jobs.id, id), eq(jobs.companyId, member.companyId)))
      .for("update");
    if (!job) return false;
    await tx.delete(jobManagers).where(eq(jobManagers.jobId, id));
    const chosen = userIds.filter(isId);
    if (chosen.length > 0)
      // Reads the team again, so an id from another company adds nothing.
      await tx.insert(jobManagers).select(
        tx
          .select({
            jobId: sql<string>`${id}::uuid`.as("job_id"),
            userId: members.userId,
            companyId: members.companyId,
          })
          .from(members)
          .where(
            and(
              eq(members.companyId, member.companyId),
              eq(members.role, "hiring_manager"),
              inArray(members.userId, chosen),
            ),
          ),
      );
    return true;
  });
}
