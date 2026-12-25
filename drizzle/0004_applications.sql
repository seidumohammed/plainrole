CREATE TYPE "public"."file_status" AS ENUM('uploaded', 'checking', 'clean');--> statement-breakpoint
ALTER TYPE "public"."email_kind" ADD VALUE 'confirm_application';--> statement-breakpoint
ALTER TYPE "public"."email_kind" ADD VALUE 'already_applied';--> statement-breakpoint
ALTER TYPE "public"."email_kind" ADD VALUE 'application_received';--> statement-breakpoint
ALTER TYPE "public"."email_kind" ADD VALUE 'cv_refused';--> statement-breakpoint
CREATE TABLE "applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"job_title" text NOT NULL,
	"answers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmed_at" timestamp with time zone,
	CONSTRAINT "applications_lower_email" CHECK ("applications"."email" = lower("applications"."email"))
);
--> statement-breakpoint
CREATE TABLE "files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"size" integer NOT NULL,
	"status" "file_status" DEFAULT 'uploaded' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_try_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "files_application_id_unique" UNIQUE("application_id")
);
--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "questions" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_job" FOREIGN KEY ("job_id","company_id") REFERENCES "public"."jobs"("id","company_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "applications_once" ON "applications" USING btree ("job_id","email") WHERE "applications"."confirmed_at" is not null;--> statement-breakpoint
CREATE INDEX "applications_unconfirmed" ON "applications" USING btree ("created_at") WHERE "applications"."confirmed_at" is null;--> statement-breakpoint
CREATE INDEX "applications_company" ON "applications" USING btree ("company_id","job_id");--> statement-breakpoint
CREATE INDEX "files_due" ON "files" USING btree ("next_try_at") WHERE "files"."application_id" is null or "files"."status" = 'checking';