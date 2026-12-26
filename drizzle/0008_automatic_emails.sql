ALTER TYPE "public"."email_kind" ADD VALUE 'moved';--> statement-breakpoint
ALTER TYPE "public"."email_kind" ADD VALUE 'appointment_set';--> statement-breakpoint
ALTER TYPE "public"."email_kind" ADD VALUE 'appointment_off';--> statement-breakpoint
ALTER TYPE "public"."email_kind" ADD VALUE 'appointment_reminder';--> statement-breakpoint
ALTER TYPE "public"."email_kind" ADD VALUE 'confirm_alert';--> statement-breakpoint
ALTER TYPE "public"."email_kind" ADD VALUE 'alert';--> statement-breakpoint
ALTER TYPE "public"."event_kind" ADD VALUE 'set_time';--> statement-breakpoint
ALTER TYPE "public"."event_kind" ADD VALUE 'cancelled_time';--> statement-breakpoint
CREATE TABLE "alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"query" text NOT NULL,
	"every_days" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmed_at" timestamp with time zone,
	"seen_until" timestamp with time zone DEFAULT now() NOT NULL,
	"next_at" timestamp with time zone,
	CONSTRAINT "alerts_run_once_confirmed" CHECK (("alerts"."confirmed_at" is null) = ("alerts"."next_at" is null)),
	CONSTRAINT "alerts_lower_email" CHECK ("alerts"."email" = lower("alerts"."email"))
);
--> statement-breakpoint
CREATE TABLE "appointments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"step" "application_step" NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"time_zone" text NOT NULL,
	"place" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"ended_by_move" boolean DEFAULT false NOT NULL,
	CONSTRAINT "appointments_steps" CHECK ("appointments"."step" in ('call', 'interview'))
);
--> statement-breakpoint
CREATE TABLE "templates" (
	"company_id" uuid NOT NULL,
	"step" "application_step" NOT NULL,
	"body" text NOT NULL,
	CONSTRAINT "templates_company_id_step_pk" PRIMARY KEY("company_id","step")
);
--> statement-breakpoint
ALTER TABLE "emails" ADD COLUMN "event_id" uuid;--> statement-breakpoint
ALTER TABLE "emails" ADD COLUMN "appointment_id" uuid;--> statement-breakpoint
ALTER TABLE "emails" ADD COLUMN "alert_id" uuid;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "templates" ADD CONSTRAINT "templates_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "alerts_once" ON "alerts" USING btree ("email","query") WHERE "alerts"."confirmed_at" is not null;--> statement-breakpoint
CREATE INDEX "alerts_due" ON "alerts" USING btree ("next_at");--> statement-breakpoint
CREATE UNIQUE INDEX "appointments_one_at_a_time" ON "appointments" USING btree ("application_id") WHERE "appointments"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "appointments_history" ON "appointments" USING btree ("application_id","created_at");--> statement-breakpoint
ALTER TABLE "emails" ADD CONSTRAINT "emails_event_id_application_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."application_events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emails" ADD CONSTRAINT "emails_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emails" ADD CONSTRAINT "emails_alert_id_alerts_id_fk" FOREIGN KEY ("alert_id") REFERENCES "public"."alerts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "emails_alert" ON "emails" USING btree ("alert_id");--> statement-breakpoint
CREATE UNIQUE INDEX "emails_once_for_event" ON "emails" USING btree ("event_id","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "emails_once_for_appointment" ON "emails" USING btree ("appointment_id","kind");