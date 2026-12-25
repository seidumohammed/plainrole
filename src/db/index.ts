import "server-only";
import { connect, type Database } from "./client";

// Next.js reloads files during development. Keeping the connection here stops
// each reload from opening more.
const store = globalThis as { plainroleDb?: Database };

// A page that takes longer has failed. Stop, and free the connection.
const LONGEST_QUERY = 5_000;

/** Connects on first use, so the site can be built without a database. */
export function getDb(): Database {
  if (!store.plainroleDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    store.plainroleDb = connect(url, 5, LONGEST_QUERY).db;
  }
  return store.plainroleDb;
}
