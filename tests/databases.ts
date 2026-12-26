import { resolve } from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { connect, type Database } from "../src/db/client";
import {
  alerts,
  companies,
  emails,
  files,
  jobs,
  users,
} from "../src/db/schema";

/** Where the browser tests find the emails that the site sent. */
export const MAIL = resolve(".mail/tests");
/** Where the site keeps the CVs of the browser tests. */
export const FILES = resolve(".files/tests");

type TestDatabase =
  | "plainrole_test"
  | "plainrole_company"
  | "plainrole_email"
  | "plainrole_apply"
  | "plainrole_admin"
  | "plainrole_notify"
  | "plainrole_e2e"
  | "plainrole_speed";

/** The local address with another database name. */
export function databaseUrl(name: TestDatabase) {
  const url = new URL(
    process.env.DATABASE_URL ??
      "postgres://plainrole:plainrole_dev@127.0.0.1:5441/plainrole",
  );
  if (!["127.0.0.1", "localhost"].includes(url.hostname))
    throw new Error("Tests empty their database, so they only run locally");
  url.pathname = `/${name}`;
  // Losing test data in a power cut does not matter, so do not wait for the disk.
  url.searchParams.set("options", "-c synchronous_commit=off");
  return url.href;
}

/** An empty, up-to-date test database. */
export async function freshDatabase(name: TestDatabase) {
  const { db, pool } = connect(databaseUrl(name));
  await migrate(db, { migrationsFolder: "drizzle" });
  await db.execute(
    `truncate companies, users, emails, files, search_words, admin_sessions,
      admin_events, reports, job_refreshes, job_sources, alerts cascade`,
  );
  return { db, pool };
}

/** For between tests. Much quicker than "truncate" when there is little. */
export async function emptyTables(db: Database) {
  await db.delete(jobs);
  await db.delete(companies);
  await db.delete(users);
  await db.delete(emails);
  await db.delete(alerts);
  await db.delete(files);
}
