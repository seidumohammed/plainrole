CREATE TYPE "public"."admin_action" AS ENUM('signed_in', 'approved_company', 'blocked_company', 'hid_job', 'showed_job', 'dismissed_reports', 'asked_for_jobs');--> statement-breakpoint
CREATE TYPE "public"."report_reason" AS ENUM('scam', 'asks_for_money', 'wrong_facts', 'unfair', 'closed', 'other');--> statement-breakpoint
CREATE TYPE "public"."standing" AS ENUM('waiting', 'approved', 'blocked');--> statement-breakpoint
ALTER TYPE "public"."email_kind" ADD VALUE 'company_approved';--> statement-breakpoint
ALTER TYPE "public"."email_kind" ADD VALUE 'company_blocked';--> statement-breakpoint
CREATE TABLE "admin_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin" text NOT NULL,
	"action" "admin_action" NOT NULL,
	"company_id" uuid,
	"job_id" uuid,
	"subject" text DEFAULT '' NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"admin" text NOT NULL,
	"code_step" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "admin_sessions_code_once" UNIQUE("admin","code_step")
);
--> statement-breakpoint
CREATE TABLE "job_refreshes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"added" integer DEFAULT 0 NOT NULL,
	"removed" integer DEFAULT 0 NOT NULL,
	"total" integer,
	"problem" text
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid,
	"job_title" text NOT NULL,
	"employer" text NOT NULL,
	"reason" "report_reason" NOT NULL,
	"details" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"handled_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "website" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "standing" "standing" DEFAULT 'waiting' NOT NULL;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "approved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "hidden_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "admin_events" ADD CONSTRAINT "admin_events_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_events" ADD CONSTRAINT "admin_events_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_events_newest" ON "admin_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "admin_events_company" ON "admin_events" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "admin_events_job" ON "admin_events" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "job_refreshes_newest" ON "job_refreshes" USING btree ("source","started_at");--> statement-breakpoint
CREATE INDEX "reports_job" ON "reports" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "reports_waiting" ON "reports" USING btree ("created_at") WHERE "reports"."handled_at" is null;