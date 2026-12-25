/**
 * Loads the invented companies and jobs. Run it again to move the closing
 * dates forward. It only touches its own companies and jobs.
 */
import { loadSample } from "../sample/load";
import { connect } from "../src/db/client";
import { setting } from "./env";

const { db, pool } = connect(setting("DATABASE_URL"), 1);
const loaded = await loadSample(db, new Date());
await pool.end();
console.log(`Loaded ${loaded.companies} companies and ${loaded.jobs} jobs`);
