import { rm } from "node:fs/promises";
import { loadSample } from "../../sample/load";
import { freshDatabase, MAIL } from "../databases";

export default async function setup() {
  await rm(MAIL, { recursive: true, force: true });
  const { db, pool } = await freshDatabase("plainrole_e2e");
  await loadSample(db, new Date());
  await pool.end();
}
