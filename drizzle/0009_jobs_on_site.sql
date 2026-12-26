ALTER TABLE "jobs" DROP CONSTRAINT "published_jobs_show_the_four_facts";--> statement-breakpoint
ALTER TABLE "jobs" ALTER COLUMN "level" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "published_jobs_show_the_four_facts" CHECK ("jobs"."status" = 'draft' or (
        "jobs"."pay_min" is not null and "jobs"."pay_max" is not null
        and "jobs"."currency" is not null and "jobs"."pay_period" is not null
        and "jobs"."workplace" is not null and "jobs"."closes_on" is not null
        and "jobs"."published_at" is not null and "jobs"."kind" is not null
        and ("jobs"."source" is not null
          or ("jobs"."hours" is not null and "jobs"."contract" is not null
            and "jobs"."level" is not null))
      ));--> statement-breakpoint
-- Freelance work for companies that train AI, sorted by its title until now.
update jobs set kind = 'ai_training'
-- Compared as text: a fresh database runs every migration in one go, and may
-- not yet use a value that an earlier one added to the type.
where source is not null and contract::text = 'contractor'
  and lower(employer) in ('invisible technologies', 'mercor', 'micro1',
    'mindrift', 'oneforma', 'rise data labs', 'volga partners',
    'xperteez technology');
