import { loadSample } from "../../sample/load";
import { freshDatabase } from "../databases";

export default async function setup() {
  const { db, pool } = await freshDatabase("plainrole_e2e");
  await loadSample(db, new Date());
  await pool.end();
}
