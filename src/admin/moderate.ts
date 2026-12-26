/**
 * What an administrator can see and do. Applicants, their CVs and the notes
 * about them are not here, so no page of this area can show them.
 */
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  isNotNull,
  isNull,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { isId } from "@/company/errors";
import type { Database } from "@/db/client";
import { isOpen, isRunning, jobColumns } from "@/db/queries";
import {
  adminEvents,
  companies,
  jobRefreshes,
  jobs,
  jobSources,
  members,
  reports,
  users,
  type AdminAction,
  type Standing,
} from "@/db/schema";
import {
  companyApprovedMessage,
  companyBlockedMessage,
} from "@/email/messages";
import { addEmail } from "@/email/outbox";
import { siteUrl } from "@/lib/settings";

export async function overview(db: Database) {
  const [[open], [waiting], [reported], sources] = await Promise.all([
    db
      .select({
        total: count(),
        own: sql<number>`count(*) filter (where ${jobs.source} is null)`.mapWith(
          Number,
        ),
      })
      .from(jobs)
      .where(isOpen),
    db
      .select({ total: count() })
      .from(companies)
      .where(eq(companies.standing, "waiting")),
    db
      .select({
        total: sql<number>`count(distinct ${reports.jobId})`.mapWith(Number),
      })
      .from(reports)
      .where(isNull(reports.handledAt)),
    listSources(db),
  ]);
  return {
    open: open!,
    waiting: waiting!.total,
    reported: reported!.total,
    sources,
  };
}

/** Each platform with its newest rounds, so a missed day is easy to see. */
export async function listSources(db: Database, most = 10) {
  const [sources, totals] = await Promise.all([
    db
      .select({
        name: jobSources.name,
        finishedAt: jobSources.finishedAt,
        nextTryAt: jobSources.nextTryAt,
        late: sql<boolean>`coalesce(
          ${jobSources.finishedAt} < now() - interval '30 hours', true)`,
      })
      .from(jobSources)
      .orderBy(asc(jobSources.name)),
    db
      .select({ source: jobs.source, total: count() })
      .from(jobs)
      .where(and(isNotNull(jobs.source), isOpen))
      .groupBy(jobs.source),
  ]);
  return Promise.all(
    sources.map(async (source) => ({
      ...source,
      open: totals.find((row) => row.source === source.name)?.total ?? 0,
      rounds: await db
        .select()
        .from(jobRefreshes)
        .where(eq(jobRefreshes.source, source.name))
        .orderBy(desc(jobRefreshes.startedAt))
        .limit(most),
    })),
  );
}

export function listCompanies(db: Database, standing: Standing) {
  return db
    .select({
      id: companies.id,
      name: companies.name,
      city: companies.city,
      country: companies.country,
      createdAt: companies.createdAt,
      published: count(jobs.id),
    })
    .from(companies)
    .leftJoin(
      jobs,
      and(eq(jobs.companyId, companies.id), ne(jobs.status, "draft")),
    )
    .where(eq(companies.standing, standing))
    .groupBy(companies.id)
    .orderBy(asc(companies.createdAt), asc(companies.id))
    .limit(200);
}

export async function getCompany(db: Database, id: string) {
  if (!isId(id)) return null;
  const [company] = await db
    .select()
    .from(companies)
    .where(eq(companies.id, id));
  if (!company) return null;
  const [owners, published, history] = await Promise.all([
    db
      .select({ name: users.name, email: users.email })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(and(eq(members.companyId, id), eq(members.role, "owner")))
      .orderBy(asc(users.name)),
    // A draft is nobody's business but the company's.
    db
      .select({
        id: jobs.id,
        title: jobs.title,
        summary: jobs.summary,
        hiddenAt: jobs.hiddenAt,
        running: sql<boolean>`${isRunning}`,
      })
      .from(jobs)
      .where(and(eq(jobs.companyId, id), ne(jobs.status, "draft")))
      .orderBy(desc(jobs.publishedAt))
      .limit(50),
    listEvents(db, { companyId: id }),
  ]);
  return { company, owners, jobs: published, history };
}

export type Decision = "done" | "missing" | "changed";

/**
 * Approves or blocks a company. `seen` is what the page showed. If a colleague
 * decided in between, nothing is changed.
 */
export async function decideCompany(
  db: Database,
  admin: string,
  id: string,
  seen: Standing,
  to: "approved" | "blocked",
  reason: string,
): Promise<{ result: Decision; slug?: string }> {
  if (!isId(id)) return { result: "missing" };
  return db.transaction(async (tx) => {
    const [company] = await tx
      .select()
      .from(companies)
      .where(eq(companies.id, id))
      .for("update");
    if (!company) return { result: "missing" };
    if (company.standing !== seen || seen === to) return { result: "changed" };
    const first = to === "approved" && !company.approvedAt;
    await tx
      .update(companies)
      .set({ standing: to, ...(first && { approvedAt: sql`now()` }) })
      .where(eq(companies.id, id));
    // Jobs that waited for us are new to visitors only from now on.
    if (first)
      await tx
        .update(jobs)
        .set({ publishedAt: sql`now()` })
        .where(and(eq(jobs.companyId, id), isRunning));
    await tx.insert(adminEvents).values({
      admin,
      action: to === "approved" ? "approved_company" : "blocked_company",
      companyId: id,
      subject: company.name,
      reason,
    });
    const owners = await tx
      .select({ email: users.email })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(and(eq(members.companyId, id), eq(members.role, "owner")));
    for (const { email } of owners)
      await (to === "approved"
        ? addEmail(
            tx,
            "company_approved",
            email,
            companyApprovedMessage(company.name, `${siteUrl()}/company`),
          )
        : addEmail(
            tx,
            "company_blocked",
            email,
            companyBlockedMessage(company.name, reason),
          ));
    return { result: "done", slug: company.slug };
  });
}

/** The reason the company itself is shown. */
export async function whyBlocked(db: Database, companyId: string) {
  const [event] = await db
    .select({ reason: adminEvents.reason })
    .from(adminEvents)
    .where(
      and(
        eq(adminEvents.companyId, companyId),
        eq(adminEvents.action, "blocked_company"),
      ),
    )
    .orderBy(desc(adminEvents.createdAt))
    .limit(1);
  return event?.reason ?? "";
}

const employer = sql<string>`coalesce(${jobs.employer}, ${companies.name})`;

/** Published jobs with these words in the title or the employer's name. */
export function findJobs(db: Database, words: string, hidden: boolean) {
  const like = `%${words.replace(/[\\%_]/g, "\\$&")}%`;
  return db
    .select({
      id: jobs.id,
      title: jobs.title,
      employer,
      source: jobs.source,
      hiddenAt: jobs.hiddenAt,
      running: sql<boolean>`${isRunning}`,
    })
    .from(jobs)
    .leftJoin(companies, eq(companies.id, jobs.companyId))
    .where(
      and(
        ne(jobs.status, "draft"),
        hidden ? isNotNull(jobs.hiddenAt) : undefined,
        words
          ? or(
              ilike(jobs.title, like),
              ilike(jobs.employer, like),
              ilike(companies.name, like),
            )
          : undefined,
      ),
    )
    .orderBy(desc(jobs.publishedAt), asc(jobs.id))
    .limit(50);
}

export async function getJob(db: Database, id: string) {
  if (!isId(id)) return null;
  const [found] = await db
    .select({ job: jobColumns, company: companies })
    .from(jobs)
    .leftJoin(companies, eq(companies.id, jobs.companyId))
    .where(and(eq(jobs.id, id), ne(jobs.status, "draft")));
  if (!found) return null;
  const [said, history] = await Promise.all([
    db
      .select()
      .from(reports)
      .where(eq(reports.jobId, id))
      .orderBy(desc(reports.createdAt))
      .limit(100),
    listEvents(db, { jobId: id }),
  ]);
  return { ...found, reports: said, history };
}

/** Jobs with reports nobody has dealt with, the longest waiting first. */
export function listReported(db: Database) {
  const first = sql<string>`min(${reports.createdAt})`;
  return db
    .select({
      jobId: jobs.id,
      title: jobs.title,
      employer,
      total: count(),
      reasons: sql<string[]>`array_agg(distinct ${reports.reason}::text)`,
      first: first.mapWith(reports.createdAt),
    })
    .from(reports)
    .innerJoin(jobs, eq(jobs.id, reports.jobId))
    .leftJoin(companies, eq(companies.id, jobs.companyId))
    .where(isNull(reports.handledAt))
    .groupBy(jobs.id, companies.id)
    .orderBy(asc(first))
    .limit(200);
}

/**
 * Hides a job, shows it again, or closes its reports without hiding it. Hiding
 * also closes the reports.
 */
export async function decideJob(
  db: Database,
  admin: string,
  id: string,
  action: "hid_job" | "showed_job" | "dismissed_reports",
  reason: string,
): Promise<{
  result: Decision;
  jobSlug?: string;
  companySlug?: string | null;
}> {
  if (!isId(id)) return { result: "missing" };
  return db.transaction(async (tx) => {
    const [found] = await tx
      .select({
        title: jobs.title,
        slug: jobs.slug,
        hiddenAt: jobs.hiddenAt,
        employer,
        companySlug: companies.slug,
        companyId: jobs.companyId,
      })
      .from(jobs)
      .leftJoin(companies, eq(companies.id, jobs.companyId))
      .where(and(eq(jobs.id, id), ne(jobs.status, "draft")))
      .for("update", { of: jobs });
    if (!found) return { result: "missing" };
    if (action !== "dismissed_reports") {
      const hide = action === "hid_job";
      if (hide === !!found.hiddenAt) return { result: "changed" };
      await tx
        .update(jobs)
        .set({ hiddenAt: hide ? sql`now()` : null })
        .where(eq(jobs.id, id));
    }
    if (action !== "showed_job") {
      const closed = await tx
        .update(reports)
        .set({ handledAt: sql`now()` })
        .where(and(eq(reports.jobId, id), isNull(reports.handledAt)))
        .returning({ id: reports.id });
      if (action === "dismissed_reports" && closed.length === 0)
        return { result: "changed" };
    }
    await tx.insert(adminEvents).values({
      admin,
      action,
      jobId: id,
      companyId: found.companyId,
      subject: `${found.title}, ${found.employer}`,
      reason,
    });
    return {
      result: "done",
      jobSlug: found.slug,
      companySlug: found.companySlug,
    };
  });
}

export const recordEvent = (
  db: Database,
  admin: string,
  action: AdminAction,
  subject: string,
) => db.insert(adminEvents).values({ admin, action, subject });

export function listEvents(
  db: Database,
  about: { companyId?: string; jobId?: string } = {},
) {
  return db
    .select()
    .from(adminEvents)
    .where(
      and(
        about.companyId
          ? eq(adminEvents.companyId, about.companyId)
          : undefined,
        about.jobId ? eq(adminEvents.jobId, about.jobId) : undefined,
      ),
    )
    .orderBy(desc(adminEvents.createdAt), desc(adminEvents.id))
    .limit(200);
}
