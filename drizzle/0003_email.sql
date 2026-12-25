CREATE TYPE "public"."email_kind" AS ENUM('confirm_address', 'already_here', 'reset_password', 'password_changed', 'invitation');--> statement-breakpoint
CREATE TYPE "public"."email_status" AS ENUM('waiting', 'sent', 'failed', 'cancelled');--> statement-breakpoint
CREATE TABLE "emails" (
	"id" uuid PRIMARY KEY NOT NULL,
	"kind" "email_kind" NOT NULL,
	"recipient" text NOT NULL,
	"company_id" uuid,
	"sealed" text,
	"status" "email_status" DEFAULT 'waiting' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_try_at" timestamp with time zone DEFAULT now() NOT NULL,
	"give_up_at" timestamp with time zone NOT NULL,
	"problem" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "emails_text_only_while_waiting" CHECK (("emails"."status" = 'waiting') = ("emails"."sealed" is not null)),
	CONSTRAINT "emails_finished" CHECK (("emails"."status" = 'waiting') = ("emails"."finished_at" is null))
);
--> statement-breakpoint
ALTER TABLE "invitations" ADD COLUMN "email_id" uuid;--> statement-breakpoint
ALTER TABLE "emails" ADD CONSTRAINT "emails_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "emails_due" ON "emails" USING btree ("next_try_at") WHERE "emails"."status" = 'waiting';--> statement-breakpoint
CREATE INDEX "emails_recent" ON "emails" USING btree ("recipient","kind","created_at");--> statement-breakpoint
CREATE INDEX "emails_company" ON "emails" USING btree ("company_id","created_at");--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_email_id_emails_id_fk" FOREIGN KEY ("email_id") REFERENCES "public"."emails"("id") ON DELETE set null ON UPDATE no action;