/**
 * Runs before the live site starts. It updates the database and, on the
 * demonstration site, moves the sample dates forward. The free server restarts
 * whenever it wakes, so the closing dates stay in the future.
 */
import { setTimeout as wait } from "node:timers/promises";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { loadSample } from "../sample/load";
import { connect } from "../src/db/client";

async function prepare() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const { db, pool } = connect(url, 1);
  try {
    // The free database sleeps too, and can take a few seconds to answer.
    for (let attempt = 1; ; attempt++) {
      try {
        await pool.query("select 1");
        break;
      } catch (error) {
        if (attempt === 5) throw error;
        await wait(attempt * 1000);
      }
    }
    await migrate(db, { migrationsFolder: "drizzle" });
    if (process.env.SAMPLE_DATA === "true") {
      const { jobs } = await loadSample(db, new Date());
      console.log(`Refreshed ${jobs} sample jobs`);
    }
  } finally {
    await pool.end();
  }
}

prepare().catch((error) => {
  console.error("The database could not be prepared:", error);
  process.exit(1);
});
