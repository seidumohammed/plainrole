import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  customType,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const searchVector = customType<{ data: string }>({
  dataType: () => "tsvector",
});

export const jobStatus = pgEnum("job_status", ["draft", "open", "closed"]);
export const workplace = pgEnum("workplace", [
  "on_site",
  "hybrid",
  "remote", // Only from the countries in remote_countries.
  "remote_worldwide",
]);
export const hours = pgEnum("hours", ["full_time", "part_time"]);
export const contract = pgEnum("contract", [
  "permanent",
  "fixed_term",
  "temporary",
  "contractor",
  "internship",
]);
export const level = pgEnum("level", ["entry", "mid", "senior", "lead"]);
export const payPeriod = pgEnum("pay_period", ["hour", "month", "year"]);

/** A company's first job is public only once an administrator approves it. */
export const standing = pgEnum("standing", ["waiting", "approved", "blocked"]);

export const role = pgEnum("role", ["owner", "recruiter", "hiring_manager"]);

const moment = (name: string) => timestamp(name, { withTimezone: true });

export const companies = pgTable("companies", {
  id: uuid().primaryKey().defaultRandom(),
  slug: text().notNull().unique(),
  name: text().notNull(),
  industry: text().notNull(),
  tagline: text().notNull(),
  about: text().notNull(),
  teamSize: text("team_size").notNull(),
  // Helps the administrator to check who they are.
  website: text(),
  standing: standing().notNull().default("waiting"),
  // The first approval. Later ones do not make old jobs look new.
  approvedAt: timestamp("approved_at", { withTimezone: true }),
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
    // Empty for a job from another site. It has an employer instead, because
    // we cannot say anything about a company that did not sign up.
    companyId: uuid("company_id").references(() => companies.id),
    source: text(),
    sourceId: text("source_id"),
    employer: text(),
    applyUrl: text("apply_url"),
    description: text(),
    // When the other site last said that the job is still open.
    checkedAt: moment("checked_at"),
    slug: text().notNull().unique(),
    status: jobStatus().notNull().default("draft"),
    title: text().notNull(),
    summary: text().notNull().default(""),
    duties: text().array().notNull().default([]),
    needs: text().array().notNull().default([]),
    benefits: text().array().notNull().default([]),
    hiringSteps: text("hiring_steps").array().notNull().default([]),
    skills: text().array().notNull().default([]),
    // What applicants must answer, besides sending a CV.
    questions: text().array().notNull().default([]),
    // One of the kinds in lib/categories.ts.
    kind: text(),
    contract: contract().default("permanent"),
    // Only a job from another site can be without one.
    level: level().default("mid"),

    // The four facts. A draft may leave them empty, a published job may not.
    // Pay is in the smallest unit of the currency, such as pence.
    payMin: integer("pay_min"),
    payMax: integer("pay_max"),
    currency: char({ length: 3 }),
    payPeriod: payPeriod("pay_period"),
    workplace: workplace(),
    city: text(),
    country: char({ length: 2 }),
    // Two-letter codes, for "remote" only.
    remoteCountries: text("remote_countries").array().notNull().default([]),
    hours: hours(),
    closesOn: date("closes_on"),

    timeZone: text("time_zone").notNull().default("UTC"),
    // The end of the closing day, where the job is. PostgreSQL works it out,
    // so it can never disagree with the two columns above.
    closesAt: timestamp("closes_at", { withTimezone: true }).generatedAlwaysAs(
      sql`((closes_on + 1)::timestamp at time zone time_zone)`,
    ),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    // Set by an administrator. The company cannot undo it.
    hiddenAt: timestamp("hidden_at", { withTimezone: true }),
    // Goes up by one with every save, so an old form cannot undo newer work.
    version: integer().notNull().default(1),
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
        and ${job.workplace} is not null and ${job.closesOn} is not null
        and ${job.publishedAt} is not null and ${job.kind} is not null
        and (${job.source} is not null
          or (${job.hours} is not null and ${job.contract} is not null
            and ${job.level} is not null))
      )`,
    ),
    check(
      "published_jobs_have_a_place_or_are_remote",
      sql`${job.status} = 'draft' or case
        when ${job.workplace} in ('on_site', 'hybrid') then
          ${job.city} is not null and ${job.country} is not null
          and cardinality(${job.remoteCountries}) = 0
        else ${job.city} is null and ${job.country} is null
          and (${job.workplace} = 'remote')
            = (cardinality(${job.remoteCountries}) > 0)
      end`,
    ),
    check(
      "jobs_come_from_a_company_or_a_source",
      sql`case when ${job.source} is null
        then ${job.companyId} is not null
          and num_nonnulls(${job.sourceId}, ${job.employer}, ${job.applyUrl},
            ${job.description}, ${job.checkedAt}) = 0
        else ${job.companyId} is null
          and num_nulls(${job.sourceId}, ${job.employer}, ${job.applyUrl},
            ${job.description}, ${job.checkedAt}) = 0
      end`,
    ),
    unique("jobs_source").on(job.source, job.sourceId),
    check(
      "pay_range_makes_sense",
      sql`${job.payMin} > 0 and ${job.payMax} >= ${job.payMin}`,
    ),
    // The order must match newestFirst in queries.ts, or it is not used.
    index("jobs_open_newest")
      .on(job.publishedAt.desc().nullsFirst(), job.id)
      .where(sql`${job.status} = 'open'`),
    index("jobs_company").on(job.companyId),
    // Lets job_managers point at a job and its company together.
    unique("jobs_id_company").on(job.id, job.companyId),
  ],
);

/** When each outside source of jobs was read, and when it is due again. */
export const jobSources = pgTable("job_sources", {
  name: text().primaryKey(),
  attempts: integer().notNull().default(0),
  nextTryAt: moment("next_try_at").notNull().defaultNow(),
  finishedAt: moment("finished_at"),
});

/** Words used in titles, skills and company names, to correct spelling. */
export const searchWords = pgTable(
  "search_words",
  { word: text().primaryKey() },
  (row) => [
    index("search_words_similar").using("gin", row.word.op("gin_trgm_ops")),
  ],
);

// The next four tables belong to Better Auth, which decides their columns.

export const users = pgTable("users", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text(),
  createdAt: moment("created_at").notNull().defaultNow(),
  updatedAt: moment("updated_at").notNull().defaultNow(),
});

const ownedByUser = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

export const sessions = pgTable(
  "sessions",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: ownedByUser(),
    token: text().notNull().unique(),
    expiresAt: moment("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: moment("created_at").notNull().defaultNow(),
    updatedAt: moment("updated_at").notNull().defaultNow(),
  },
  (session) => [index("sessions_user").on(session.userId)],
);

/** A way to sign in. Here that is always a password, stored as a hash. */
export const accounts = pgTable(
  "accounts",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: ownedByUser(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    password: text(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: moment("access_token_expires_at"),
    refreshTokenExpiresAt: moment("refresh_token_expires_at"),
    scope: text(),
    createdAt: moment("created_at").notNull().defaultNow(),
    updatedAt: moment("updated_at").notNull().defaultNow(),
  },
  (account) => [
    index("accounts_user").on(account.userId),
    unique("accounts_provider_account").on(
      account.providerId,
      account.accountId,
    ),
  ],
);

export const verifications = pgTable(
  "verifications",
  {
    id: uuid().primaryKey().defaultRandom(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: moment("expires_at").notNull(),
    createdAt: moment("created_at").notNull().defaultNow(),
    updatedAt: moment("updated_at").notNull().defaultNow(),
  },
  (row) => [index("verifications_identifier").on(row.identifier)],
);

/** Who works where. The user is the key, so nobody can be in two companies. */
export const members = pgTable(
  "members",
  {
    userId: ownedByUser().primaryKey(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    role: role().notNull(),
    joinedAt: moment("joined_at").notNull().defaultNow(),
  },
  (member) => [
    index("members_company").on(member.companyId),
    unique("members_user_company").on(member.userId, member.companyId),
  ],
);

export const emailKind = pgEnum("email_kind", [
  "confirm_address",
  "already_here",
  "reset_password",
  "password_changed",
  "invitation",
  "confirm_application",
  "already_applied",
  "application_received",
  "cv_refused",
  "company_approved",
  "company_blocked",
  "moved",
  "appointment_set",
  "appointment_off",
  "appointment_reminder",
  "confirm_alert",
  "alert",
]);

export const emailStatus = pgEnum("email_status", [
  "waiting",
  "sent",
  "failed",
  "cancelled",
]);

/** Emails to send, and a short record of those that went. */
export const emails = pgTable(
  "emails",
  {
    id: uuid().primaryKey(),
    kind: emailKind().notNull(),
    recipient: text().notNull(),
    // Set when a company caused the email, to limit how many it can send.
    companyId: uuid("company_id").references(() => companies.id, {
      onDelete: "cascade",
    }),
    // What caused the email, if it must still be true when the email goes.
    eventId: uuid("event_id").references(() => applicationEvents.id, {
      onDelete: "cascade",
    }),
    appointmentId: uuid("appointment_id").references(() => appointments.id, {
      onDelete: "cascade",
    }),
    // Stopping an alert deletes it, and its waiting emails with it.
    alertId: uuid("alert_id").references(() => alerts.id, {
      onDelete: "cascade",
    }),
    // The locked text. Only a waiting email has one.
    sealed: text(),
    status: emailStatus().notNull().default("waiting"),
    attempts: integer().notNull().default(0),
    nextTryAt: moment("next_try_at").notNull().defaultNow(),
    giveUpAt: moment("give_up_at").notNull(),
    problem: text(),
    createdAt: moment("created_at").notNull().defaultNow(),
    finishedAt: moment("finished_at"),
  },
  (email) => [
    index("emails_due")
      .on(email.nextTryAt)
      .where(sql`${email.status} = 'waiting'`),
    index("emails_recent").on(email.recipient, email.kind, email.createdAt),
    index("emails_company").on(email.companyId, email.createdAt),
    index("emails_alert").on(email.alertId),
    // One event sends one email of each kind, whatever the code does.
    uniqueIndex("emails_once_for_event").on(email.eventId, email.kind),
    uniqueIndex("emails_once_for_appointment").on(
      email.appointmentId,
      email.kind,
    ),
    check(
      "emails_text_only_while_waiting",
      sql`(${email.status} = 'waiting') = (${email.sealed} is not null)`,
    ),
    check(
      "emails_finished",
      sql`(${email.status} = 'waiting') = (${email.finishedAt} is null)`,
    ),
  ],
);

export const invitations = pgTable(
  "invitations",
  {
    id: uuid().primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    email: text().notNull(),
    role: role().notNull(),
    // Only a fingerprint of the link is kept. A stolen copy of this table
    // cannot be used to join a company.
    tokenHash: text("token_hash").notNull().unique(),
    emailId: uuid("email_id").references(() => emails.id, {
      onDelete: "set null",
    }),
    expiresAt: moment("expires_at").notNull(),
    usedAt: moment("used_at"),
    createdAt: moment("created_at").notNull().defaultNow(),
  },
  (row) => [
    uniqueIndex("invitations_one_waiting")
      .on(row.companyId, row.email)
      .where(sql`${row.usedAt} is null`),
  ],
);

/**
 * The jobs a hiring manager may see. Both links include the company, so the
 * database refuses to join a job to somebody from another company.
 */
export const jobManagers = pgTable(
  "job_managers",
  {
    jobId: uuid("job_id").notNull(),
    userId: uuid("user_id").notNull(),
    companyId: uuid("company_id").notNull(),
  },
  (row) => [
    primaryKey({ columns: [row.jobId, row.userId] }),
    foreignKey({
      name: "job_managers_job",
      columns: [row.jobId, row.companyId],
      foreignColumns: [jobs.id, jobs.companyId],
    }).onDelete("cascade"),
    foreignKey({
      name: "job_managers_member",
      columns: [row.userId, row.companyId],
      foreignColumns: [members.userId, members.companyId],
    }).onDelete("cascade"),
    index("job_managers_user").on(row.userId, row.companyId),
  ],
);

export type Answer = { question: string; answer: string };

export const step = pgEnum("application_step", [
  "new",
  "call",
  "interview",
  "offer",
  "hired",
  "turned_down",
]);

/**
 * An application counts once its email address is confirmed. Until then it can
 * be anybody's, so there may be several for one address.
 */
export const applications = pgTable(
  "applications",
  {
    id: uuid().primaryKey().defaultRandom(),
    companyId: uuid("company_id").notNull(),
    jobId: uuid("job_id").notNull(),
    name: text().notNull(),
    email: text().notNull(),
    phone: text(),
    // The title and the questions as they were on the day.
    jobTitle: text("job_title").notNull(),
    answers: jsonb().$type<Answer[]>().notNull().default([]),
    createdAt: moment("created_at").notNull().defaultNow(),
    confirmedAt: moment("confirmed_at"),
    step: step().notNull().default("new"),
  },
  (row) => [
    foreignKey({
      name: "applications_job",
      columns: [row.jobId, row.companyId],
      foreignColumns: [jobs.id, jobs.companyId],
    }).onDelete("cascade"),
    uniqueIndex("applications_once")
      .on(row.jobId, row.email)
      .where(sql`${row.confirmedAt} is not null`),
    index("applications_unconfirmed")
      .on(row.createdAt)
      .where(sql`${row.confirmedAt} is null`),
    index("applications_company").on(row.companyId, row.jobId, row.step),
    check("applications_lower_email", sql`${row.email} = lower(${row.email})`),
  ],
);

export const eventKind = pgEnum("event_kind", [
  "moved",
  "opened_cv",
  "note",
  "set_time",
  "cancelled_time",
]);

/**
 * What the company did with an application: who moved it, who opened the CV,
 * and the notes. Only a note can be removed, and only by its writer.
 */
export const applicationEvents = pgTable(
  "application_events",
  {
    id: uuid().primaryKey().defaultRandom(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    kind: eventKind().notNull(),
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    // Kept here too, so the record still says who after an account is gone.
    userName: text("user_name").notNull(),
    fromStep: step("from_step"),
    toStep: step("to_step"),
    note: text(),
    createdAt: moment("created_at").notNull().defaultNow(),
  },
  (event) => [
    index("application_events_history").on(
      event.applicationId,
      event.createdAt,
    ),
    index("application_events_user").on(event.userId),
    check(
      "application_events_moves",
      sql`(${event.kind} = 'moved') = (${event.fromStep} is not null
        and ${event.toStep} is not null)`,
    ),
    check(
      "application_events_notes",
      sql`(${event.kind} = 'note') = (${event.note} is not null)`,
    ),
  ],
);

/**
 * A time for a call or an interview. A row is never changed, only ended, so
 * the applicant's page can show how things stood half an hour ago.
 */
export const appointments = pgTable(
  "appointments",
  {
    id: uuid().primaryKey().defaultRandom(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    step: step().notNull(),
    startsAt: moment("starts_at").notNull(),
    timeZone: text("time_zone").notNull(),
    // An address, a link or a phone number.
    place: text().notNull(),
    createdAt: moment("created_at").notNull().defaultNow(),
    endedAt: moment("ended_at"),
    // Moving the applicant back brings only such a time back.
    endedByMove: boolean("ended_by_move").notNull().default(false),
  },
  (row) => [
    uniqueIndex("appointments_one_at_a_time")
      .on(row.applicationId)
      .where(sql`${row.endedAt} is null`),
    index("appointments_history").on(row.applicationId, row.createdAt),
    check("appointments_steps", sql`${row.step} in ('call', 'interview')`),
  ],
);

/** A company's own words for the email that goes with a step. */
export const templates = pgTable(
  "templates",
  {
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    step: step().notNull(),
    body: text().notNull(),
  },
  (row) => [primaryKey({ columns: [row.companyId, row.step] })],
);

/** A search whose new jobs are emailed to somebody who asked for them. */
export const alerts = pgTable(
  "alerts",
  {
    id: uuid().primaryKey().defaultRandom(),
    email: text().notNull(),
    // The search as it stands in the address of the job list.
    query: text().notNull(),
    everyDays: integer("every_days").notNull(),
    createdAt: moment("created_at").notNull().defaultNow(),
    confirmedAt: moment("confirmed_at"),
    // Jobs that came before this moment were already looked at.
    seenUntil: moment("seen_until").notNull().defaultNow(),
    nextAt: moment("next_at"),
  },
  (row) => [
    uniqueIndex("alerts_once")
      .on(row.email, row.query)
      .where(sql`${row.confirmedAt} is not null`),
    index("alerts_due").on(row.nextAt),
    check(
      "alerts_run_once_confirmed",
      sql`(${row.confirmedAt} is null) = (${row.nextAt} is null)`,
    ),
    check("alerts_lower_email", sql`${row.email} = lower(${row.email})`),
  ],
);

export const fileStatus = pgEnum("file_status", [
  "uploaded", // Waiting for the applicant to confirm.
  "checking", // Waiting for the virus scan.
  "clean", // The only status in which a company may open it.
]);

/**
 * Every CV in storage. The row is written before the file, and removed after
 * it, so storage never holds a file that this table does not know about.
 */
export const files = pgTable(
  "files",
  {
    // Also the name in storage. It says nothing about the person.
    id: uuid().primaryKey().defaultRandom(),
    // Empty means nobody needs the file, so the worker deletes it. That
    // happens by itself when an application is deleted.
    applicationId: uuid("application_id")
      .unique()
      .references(() => applications.id, { onDelete: "set null" }),
    name: text().notNull(),
    type: text().notNull(),
    size: integer().notNull(),
    status: fileStatus().notNull().default("uploaded"),
    attempts: integer().notNull().default(0),
    nextTryAt: moment("next_try_at").notNull(),
    createdAt: moment("created_at").notNull().defaultNow(),
  },
  (file) => [
    index("files_due")
      .on(file.nextTryAt)
      .where(sql`${file.applicationId} is null or ${file.status} = 'checking'`),
  ],
);

/** One round of reading a source, so an administrator can see each day. */
export const jobRefreshes = pgTable(
  "job_refreshes",
  {
    id: uuid().primaryKey().defaultRandom(),
    source: text().notNull(),
    startedAt: moment("started_at").notNull().defaultNow(),
    finishedAt: moment("finished_at"),
    added: integer().notNull().default(0),
    removed: integer().notNull().default(0),
    total: integer(),
    problem: text(),
  },
  (row) => [index("job_refreshes_newest").on(row.source, row.startedAt)],
);

export const reportReason = pgEnum("report_reason", [
  "scam",
  "asks_for_money",
  "wrong_facts",
  "unfair",
  "closed",
  "other",
]);

/** What a visitor says about a job. It holds nothing about the visitor. */
export const reports = pgTable(
  "reports",
  {
    id: uuid().primaryKey().defaultRandom(),
    // Empty once a job from another site has closed and been removed.
    jobId: uuid("job_id").references(() => jobs.id, { onDelete: "set null" }),
    jobTitle: text("job_title").notNull(),
    employer: text().notNull(),
    reason: reportReason().notNull(),
    details: text().notNull().default(""),
    createdAt: moment("created_at").notNull().defaultNow(),
    handledAt: moment("handled_at"),
  },
  (row) => [
    index("reports_job").on(row.jobId),
    index("reports_waiting")
      .on(row.createdAt)
      .where(sql`${row.handledAt} is null`),
  ],
);

/** Administrators come from the settings of the server, not from a table. */
export const adminSessions = pgTable(
  "admin_sessions",
  {
    // A fingerprint. A stolen copy of this table cannot be used to sign in.
    tokenHash: text("token_hash").primaryKey(),
    admin: text().notNull(),
    // Which code from the app was used, so nobody can use it a second time.
    codeStep: integer("code_step").notNull(),
    createdAt: moment("created_at").notNull().defaultNow(),
    expiresAt: moment("expires_at").notNull(),
  },
  (row) => [unique("admin_sessions_code_once").on(row.admin, row.codeStep)],
);

export const adminAction = pgEnum("admin_action", [
  "signed_in",
  "approved_company",
  "blocked_company",
  "hid_job",
  "showed_job",
  "dismissed_reports",
  "asked_for_jobs",
]);

/** Everything an administrator did. Nothing on the site changes or removes it. */
export const adminEvents = pgTable(
  "admin_events",
  {
    id: uuid().primaryKey().defaultRandom(),
    admin: text().notNull(),
    action: adminAction().notNull(),
    companyId: uuid("company_id").references(() => companies.id, {
      onDelete: "set null",
    }),
    jobId: uuid("job_id").references(() => jobs.id, { onDelete: "set null" }),
    subject: text().notNull().default(""),
    reason: text().notNull().default(""),
    createdAt: moment("created_at").notNull().defaultNow(),
  },
  (row) => [
    index("admin_events_newest").on(row.createdAt),
    index("admin_events_company").on(row.companyId),
    index("admin_events_job").on(row.jobId),
  ],
);

export type EmailKind = (typeof emailKind.enumValues)[number];
export type Role = (typeof role.enumValues)[number];
export type Step = (typeof step.enumValues)[number];
export type Standing = (typeof standing.enumValues)[number];
export type ReportReason = (typeof reportReason.enumValues)[number];
export type AdminAction = (typeof adminAction.enumValues)[number];
export type Hours = (typeof hours.enumValues)[number];
export type Contract = (typeof contract.enumValues)[number];
export type Level = (typeof level.enumValues)[number];
export type PayPeriod = (typeof payPeriod.enumValues)[number];
export type Company = typeof companies.$inferSelect;
export type Job = Omit<typeof jobs.$inferSelect, "search">;
