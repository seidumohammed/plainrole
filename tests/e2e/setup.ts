import { rm } from "node:fs/promises";
import { loadSample } from "../../sample/load";
import { jobs } from "../../src/db/schema";
import { readHimalayas } from "../../src/sources/himalayas";
import { outside } from "../himalayas";
import { FILES, freshDatabase, MAIL } from "../databases";

export default async function setup() {
  for (const folder of [MAIL, FILES])
    await rm(folder, { recursive: true, force: true });
  const { db, pool } = await freshDatabase("plainrole_e2e");
  const now = new Date();
  await loadSample(db, now);
  // One job from another site, three days old so that it is not the first.
  const job = readHimalayas(
    outside("one", {
      locationRestrictions: ["Ghana"],
      pubDate: now.getTime() / 1000 - 3 * 86_400,
    }),
    now,
  );
  await db.insert(jobs).values({ ...job!, checkedAt: now });
  await pool.end();
}
