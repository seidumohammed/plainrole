/**
 * Runs before the live site starts. It updates the database, and takes away the
 * invented jobs of the time when the site was a demonstration.
 */
import { setTimeout as wait } from "node:timers/promises";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { removeSample } from "../sample/load";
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
    const removed = await removeSample(db);
    if (removed) console.log(`Removed ${removed} invented companies`);
  } finally {
    await pool.end();
  }
}

prepare().catch((error) => {
  console.error("The database could not be prepared:", error);
  process.exit(1);
});
