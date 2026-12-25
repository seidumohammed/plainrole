ALTER TYPE "public"."contract" ADD VALUE 'contractor';--> statement-breakpoint
ALTER TYPE "public"."contract" ADD VALUE 'internship';--> statement-breakpoint
ALTER TYPE "public"."workplace" ADD VALUE 'remote_worldwide';--> statement-breakpoint
CREATE TABLE "job_sources" (
	"name" text PRIMARY KEY NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_try_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "jobs" DROP CONSTRAINT "published_jobs_have_a_city_unless_remote";--> statement-breakpoint
ALTER TABLE "jobs" DROP CONSTRAINT "published_jobs_show_the_four_facts";--> statement-breakpoint
ALTER TABLE "jobs" ALTER COLUMN "company_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ALTER COLUMN "contract" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "source" text;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "source_id" text;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "employer" text;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "apply_url" text;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "kind" text;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "remote_countries" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
-- Written by hand from here to the constraints. The words of a job now include
-- the employer, because an outside job has no company of its own here.
CREATE OR REPLACE FUNCTION fill_job_search() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  company text := coalesce(NEW.employer,
    (SELECT name FROM companies WHERE id = NEW.company_id));
  skills text := array_to_string(NEW.skills, ' ');
BEGIN
  NEW.search :=
    setweight(to_tsvector('english', NEW.title), 'A') ||
    setweight(to_tsvector('simple', NEW.title), 'A') ||
    setweight(to_tsvector('english', skills), 'B') ||
    setweight(to_tsvector('simple', skills), 'B') ||
    setweight(to_tsvector('english',
      concat_ws(' ', company, NEW.city)), 'C') ||
    setweight(to_tsvector('english', concat_ws(' ', NEW.summary,
      array_to_string(NEW.duties, ' '), array_to_string(NEW.needs, ' '),
      NEW.description)), 'D');

  IF NEW.status <> 'draft' THEN
    -- Always added in the same order, so two saves cannot block each other.
    INSERT INTO search_words
    SELECT DISTINCT part[1] FROM regexp_matches(
      lower(concat_ws(' ', NEW.title, skills, company, NEW.city)),
      '[[:alpha:]][[:alnum:]]{2,}', 'g') AS part
    ORDER BY 1
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END
$$;--> statement-breakpoint
-- Until now a remote job named one country, in the place of an office.
UPDATE "jobs" SET "remote_countries" = array["country"::text], "country" = NULL
WHERE "workplace" = 'remote' AND "country" IS NOT NULL;--> statement-breakpoint
UPDATE "jobs" SET "kind" = 'other' WHERE "status" <> 'draft';--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_source" UNIQUE("source","source_id");--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "published_jobs_have_a_place_or_are_remote" CHECK ("jobs"."status" = 'draft' or case
        when "jobs"."workplace" in ('on_site', 'hybrid') then
          "jobs"."city" is not null and "jobs"."country" is not null
          and cardinality("jobs"."remote_countries") = 0
        else "jobs"."city" is null and "jobs"."country" is null
          and ("jobs"."workplace" = 'remote')
            = (cardinality("jobs"."remote_countries") > 0)
      end);--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_come_from_a_company_or_a_source" CHECK (case when "jobs"."source" is null
        then "jobs"."company_id" is not null
          and num_nonnulls("jobs"."source_id", "jobs"."employer", "jobs"."apply_url",
            "jobs"."description", "jobs"."checked_at") = 0
        else "jobs"."company_id" is null
          and num_nulls("jobs"."source_id", "jobs"."employer", "jobs"."apply_url",
            "jobs"."description", "jobs"."checked_at") = 0
      end);--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "published_jobs_show_the_four_facts" CHECK ("jobs"."status" = 'draft' or (
        "jobs"."pay_min" is not null and "jobs"."pay_max" is not null
        and "jobs"."currency" is not null and "jobs"."pay_period" is not null
        and "jobs"."workplace" is not null and "jobs"."closes_on" is not null
        and "jobs"."published_at" is not null and "jobs"."kind" is not null
        and ("jobs"."source" is not null
          or ("jobs"."hours" is not null and "jobs"."contract" is not null))
      ));