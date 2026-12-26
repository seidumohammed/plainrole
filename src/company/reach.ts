import { and, eq, exists, isNotNull, ne, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { applications, companies, jobManagers } from "@/db/schema";
import type { Member } from "./roles";

/**
 * The only definition of the applicants a member can reach. A hiring manager
 * who is taken off a job loses its applicants with the next click. Nobody at
 * a company sees an application before its email address is confirmed.
 */
export function within(db: Pick<Database, "select">, member: Member) {
  const own = and(
    eq(applications.companyId, member.companyId),
    isNotNull(applications.confirmedAt),
    // A blocked company loses its applicants at once, whoever is signed in.
    exists(
      db
        .select({ one: sql`1` })
        .from(companies)
        .where(
          and(
            eq(companies.id, applications.companyId),
            ne(companies.standing, "blocked"),
          ),
        ),
    ),
  );
  if (member.role !== "hiring_manager") return own;
  return and(
    own,
    exists(
      db
        .select({ one: sql`1` })
        .from(jobManagers)
        .where(
          and(
            eq(jobManagers.jobId, applications.jobId),
            eq(jobManagers.companyId, applications.companyId),
            eq(jobManagers.userId, member.userId),
          ),
        ),
    ),
  );
}
