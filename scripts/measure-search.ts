/**
 * Times searches over 20,000 generated jobs on this computer.
 * It empties and fills only the plainrole_speed database.
 */
import { sql } from "drizzle-orm";
import { loadSample } from "../sample/load";
import { searchJobs } from "../src/db/search";
import { readFilters } from "../src/lib/filters";
import { freshDatabase } from "../tests/databases";
import "./env";

const JOBS = 20_000;
const ROUNDS = 10;
const searches = [
  {},
  { q: "chef" },
  { q: "accountant leeds" },
  { q: "acountant" },
  { q: "manager" },
  { q: "xqzzt" },
  { place: "GB", hours: "full_time" },
  { place: "GB:Leeds", level: ["mid", "senior"] },
  { pay: "GBP-year", from: "40000", sort: "closing" },
  { q: "developer", work: "remote_worldwide", posted: "14" },
  { category: "technology", place: "GH" },
  { category: "technology", kind: ["web", "software"], sort: "closing" },
  { q: "customer service", hours: "part_time" },
  { q: "chef", level: "senior", place: "GB" },
];

const { db, pool } = await freshDatabase("plainrole_speed");
await loadSample(db, new Date());
// Copies of the sample with other addresses and publishing times.
await db.execute(sql`
  insert into jobs (company_id, slug, status, title, summary, duties, needs,
    benefits, hiring_steps, skills, contract, level, pay_min, pay_max, currency,
    pay_period, kind, workplace, remote_countries, city, country, hours,
    closes_on, time_zone, published_at)
  select company_id, slug || '-' || n, status, title, summary, duties, needs,
    benefits, hiring_steps, skills, contract, level, pay_min, pay_max, currency,
    pay_period, kind, workplace, remote_countries, city, country, hours,
    closes_on, time_zone, published_at - n * interval '37 seconds'
  from jobs cross join generate_series(1, ${Math.ceil(JOBS / 120) - 1}::int) as n
  where status = 'open'`);
const missing = JOBS - (await db.$count(sql`jobs`));
await db.execute(sql`
  insert into jobs (company_id, slug, status, title, summary, skills, contract,
    level, pay_min, pay_max, currency, pay_period, kind, workplace,
    remote_countries, city, country, hours, closes_on, time_zone, published_at)
  select company_id, slug || '-more', status, title, summary, skills, contract,
    level, pay_min, pay_max, currency, pay_period, kind, workplace,
    remote_countries, city, country, hours, closes_on, time_zone, published_at
  from jobs where status = 'open' order by id limit ${missing}`);
// Outside a transaction, because vacuum must be.
await pool.query("vacuum analyze jobs");
await pool.query("vacuum analyze search_words");

const at = (times: number[], share: number) =>
  times.toSorted((a, b) => a - b)[Math.ceil(times.length * share) - 1]!;
const everything: number[] = [];
const table = [];
for (const search of searches) {
  const filters = readFilters(search);
  await searchJobs(db, filters);
  const times: number[] = [];
  let total = 0;
  for (let round = 0; round < ROUNDS; round++) {
    const start = performance.now();
    total = (await searchJobs(db, filters)).choices.total;
    times.push(performance.now() - start);
  }
  everything.push(...times);
  table.push({
    search: JSON.stringify(search),
    found: total,
    "middle, ms": Math.round(at(times, 0.5)),
    "slowest, ms": Math.round(Math.max(...times)),
  });
}
console.log(
  `${await db.$count(sql`jobs`)} jobs, ${everything.length} searches`,
);
console.table(table);
console.log(
  `Half of all searches: ${Math.round(at(everything, 0.5))} ms or less`,
);
console.log(
  `95 of 100 searches: ${Math.round(at(everything, 0.95))} ms or less`,
);
await pool.end();
