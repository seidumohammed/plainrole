CREATE TYPE "public"."event_kind" AS ENUM('moved', 'opened_cv', 'note');--> statement-breakpoint
CREATE TYPE "public"."application_step" AS ENUM('new', 'call', 'interview', 'offer', 'hired', 'turned_down');--> statement-breakpoint
CREATE TABLE "application_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"kind" "event_kind" NOT NULL,
	"user_id" uuid,
	"user_name" text NOT NULL,
	"from_step" "application_step",
	"to_step" "application_step",
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "application_events_moves" CHECK (("application_events"."kind" = 'moved') = ("application_events"."from_step" is not null
        and "application_events"."to_step" is not null)),
	CONSTRAINT "application_events_notes" CHECK (("application_events"."kind" = 'note') = ("application_events"."note" is not null))
);
--> statement-breakpoint
DROP INDEX "applications_company";--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "step" "application_step" DEFAULT 'new' NOT NULL;--> statement-breakpoint
ALTER TABLE "application_events" ADD CONSTRAINT "application_events_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_events" ADD CONSTRAINT "application_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "application_events_history" ON "application_events" USING btree ("application_id","created_at");--> statement-breakpoint
CREATE INDEX "application_events_user" ON "application_events" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "applications_company" ON "applications" USING btree ("company_id","job_id","step");