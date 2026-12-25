import { sql } from "drizzle-orm";
import {
  char,
  check,
  customType,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

const searchVector = customType<{ data: string }>({
  dataType: () => "tsvector",
});

export const jobStatus = pgEnum("job_status", ["draft", "open", "closed"]);
export const workplace = pgEnum("workplace", ["on_site", "hybrid", "remote"]);
export const hours = pgEnum("hours", ["full_time", "part_time"]);
export const contract = pgEnum("contract", [
  "permanent",
  "fixed_term",
  "temporary",
]);
export const level = pgEnum("level", ["entry", "mid", "senior", "lead"]);
export const payPeriod = pgEnum("pay_period", ["hour", "month", "year"]);

export const companies = pgTable("companies", {
  id: uuid().primaryKey().defaultRandom(),
  slug: text().notNull().unique(),
  name: text().notNull(),
  industry: text().notNull(),
  tagline: text().notNull(),
  about: text().notNull(),
  teamSize: text("team_size").notNull(),
  city: text().notNull(),
  country: char({ length: 2 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const jobs = pgTable(
  "jobs",
  {
    id: uuid().primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id),
    slug: text().notNull().unique(),
    status: jobStatus().notNull().default("draft"),
    title: text().notNull(),
    summary: text().notNull().default(""),
    duties: text().array().notNull().default([]),
    needs: text().array().notNull().default([]),
    benefits: text().array().notNull().default([]),
    hiringSteps: text("hiring_steps").array().notNull().default([]),
    skills: text().array().notNull().default([]),
    contract: contract().notNull().default("permanent"),
    level: level().notNull().default("mid"),

    // The four facts. A draft may leave them empty, a published job may not.
    // Pay is in the smallest unit of the currency, such as pence.
    payMin: integer("pay_min"),
    payMax: integer("pay_max"),
    currency: char({ length: 3 }),
    payPeriod: payPeriod("pay_period"),
    workplace: workplace(),
    city: text(),
    country: char({ length: 2 }),
    hours: hours(),
    closesOn: date("closes_on"),

    timeZone: text("time_zone").notNull().default("UTC"),
    // The end of the closing day, where the job is. PostgreSQL works it out,
    // so it can never disagree with the two columns above.
    closesAt: timestamp("closes_at", { withTimezone: true }).generatedAlwaysAs(
      sql`((closes_on + 1)::timestamp at time zone time_zone)`,
    ),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Filled by a trigger, because it includes the name of the company.
    search: searchVector()
      .notNull()
      .default(sql`''::tsvector`),
  },
  (job) => [
    index("jobs_search").using("gin", job.search),
    check(
      "published_jobs_show_the_four_facts",
      sql`${job.status} = 'draft' or (
        ${job.payMin} is not null and ${job.payMax} is not null
        and ${job.currency} is not null and ${job.payPeriod} is not null
        and ${job.workplace} is not null and ${job.country} is not null
        and ${job.hours} is not null and ${job.closesOn} is not null
        and ${job.publishedAt} is not null
      )`,
    ),
    check(
      "published_jobs_have_a_city_unless_remote",
      sql`${job.status} = 'draft' or ${job.workplace} = 'remote' or ${job.city} is not null`,
    ),
    check(
      "pay_range_makes_sense",
      sql`${job.payMin} > 0 and ${job.payMax} >= ${job.payMin}`,
    ),
    // The order must match newestFirst in queries.ts, or it is not used.
    index("jobs_open_newest")
      .on(job.publishedAt.desc().nullsFirst(), job.id)
      .where(sql`${job.status} = 'open'`),
    index("jobs_company").on(job.companyId),
  ],
);

/** Words used in titles, skills and company names, to correct spelling. */
export const searchWords = pgTable(
  "search_words",
  { word: text().primaryKey() },
  (row) => [
    index("search_words_similar").using("gin", row.word.op("gin_trgm_ops")),
  ],
);

export type Company = typeof companies.$inferSelect;
export type Job = Omit<typeof jobs.$inferSelect, "search">;
