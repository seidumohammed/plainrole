import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export function connect(url: string, max = 5, longestQuery?: number) {
  const pool = new Pool({
    connectionString: url,
    max,
    statement_timeout: longestQuery,
  });
  // An idle connection can drop when the database sleeps. Without this
  // listener that would stop the whole server.
  pool.on("error", (error) => {
    console.error("A database connection was lost:", error.message);
  });
  return { db: drizzle(pool, { schema }), pool };
}

export type Database = ReturnType<typeof connect>["db"];
