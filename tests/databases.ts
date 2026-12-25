import { migrate } from "drizzle-orm/node-postgres/migrator";
import { connect } from "../src/db/client";

type TestDatabase =
  "plainrole_test" | "plainrole_company" | "plainrole_e2e" | "plainrole_speed";

/** The local address with another database name. */
export function databaseUrl(name: TestDatabase) {
  const url = new URL(
    process.env.DATABASE_URL ??
      "postgres://plainrole:plainrole_dev@127.0.0.1:5441/plainrole",
  );
  if (!["127.0.0.1", "localhost"].includes(url.hostname))
    throw new Error("Tests empty their database, so they only run locally");
  url.pathname = `/${name}`;
  return url.href;
}

/** An empty, up-to-date test database. */
export async function freshDatabase(name: TestDatabase) {
  const { db, pool } = connect(databaseUrl(name));
  await migrate(db, { migrationsFolder: "drizzle" });
  await db.execute("truncate companies, users, search_words cascade");
  return { db, pool };
}
