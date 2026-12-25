CREATE TYPE "public"."contract" AS ENUM('permanent', 'fixed_term', 'temporary');--> statement-breakpoint
CREATE TYPE "public"."hours" AS ENUM('full_time', 'part_time');--> statement-breakpoint
CREATE TYPE "public"."job_status" AS ENUM('draft', 'open', 'closed');--> statement-breakpoint
CREATE TYPE "public"."level" AS ENUM('entry', 'mid', 'senior', 'lead');--> statement-breakpoint
CREATE TYPE "public"."pay_period" AS ENUM('hour', 'month', 'year');--> statement-breakpoint
CREATE TYPE "public"."workplace" AS ENUM('on_site', 'hybrid', 'remote');--> statement-breakpoint
CREATE TABLE "companies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"industry" text NOT NULL,
	"tagline" text NOT NULL,
	"about" text NOT NULL,
	"team_size" text NOT NULL,
	"city" text NOT NULL,
	"country" char(2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "companies_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"status" "job_status" DEFAULT 'draft' NOT NULL,
	"title" text NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"duties" text[] DEFAULT '{}' NOT NULL,
	"needs" text[] DEFAULT '{}' NOT NULL,
	"benefits" text[] DEFAULT '{}' NOT NULL,
	"hiring_steps" text[] DEFAULT '{}' NOT NULL,
	"skills" text[] DEFAULT '{}' NOT NULL,
	"contract" "contract" DEFAULT 'permanent' NOT NULL,
	"level" "level" DEFAULT 'mid' NOT NULL,
	"pay_min" integer,
	"pay_max" integer,
	"currency" char(3),
	"pay_period" "pay_period",
	"workplace" "workplace",
	"city" text,
	"country" char(2),
	"hours" "hours",
	"closes_on" date,
	"time_zone" text DEFAULT 'UTC' NOT NULL,
	"closes_at" timestamp with time zone GENERATED ALWAYS AS (((closes_on + 1)::timestamp at time zone time_zone)) STORED,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jobs_slug_unique" UNIQUE("slug"),
	CONSTRAINT "published_jobs_show_the_four_facts" CHECK ("jobs"."status" = 'draft' or (
        "jobs"."pay_min" is not null and "jobs"."pay_max" is not null
        and "jobs"."currency" is not null and "jobs"."pay_period" is not null
        and "jobs"."workplace" is not null and "jobs"."country" is not null
        and "jobs"."hours" is not null and "jobs"."closes_on" is not null
        and "jobs"."published_at" is not null
      )),
	CONSTRAINT "published_jobs_have_a_city_unless_remote" CHECK ("jobs"."status" = 'draft' or "jobs"."workplace" = 'remote' or "jobs"."city" is not null),
	CONSTRAINT "pay_range_makes_sense" CHECK ("jobs"."pay_min" > 0 and "jobs"."pay_max" >= "jobs"."pay_min")
);
--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "jobs_open_newest" ON "jobs" USING btree ("published_at" DESC NULLS FIRST,"id") WHERE "jobs"."status" = 'open';--> statement-breakpoint
CREATE INDEX "jobs_company" ON "jobs" USING btree ("company_id");