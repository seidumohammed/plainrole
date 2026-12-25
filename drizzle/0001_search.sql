CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE TABLE "search_words" (
	"word" text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "search" "tsvector" DEFAULT ''::tsvector NOT NULL;--> statement-breakpoint
CREATE INDEX "search_words_similar" ON "search_words" USING gin ("word" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "jobs_search" ON "jobs" USING gin ("search");--> statement-breakpoint
-- The rest is written by hand. Drizzle does not manage functions or triggers.

-- One typed word as a search. It matches the start of the word's stem, so
-- "accounting" also finds "accountant". Short words such as "c++" must match
-- in full, or they would find almost everything. Common words such as "the" give null.
-- "it" is one of those common words, but on a job site it means IT.
CREATE FUNCTION search_term(word text) RETURNS tsquery
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT CASE
    WHEN word = 'it' THEN '''it'''::tsquery
    WHEN numnode(term) = 0 THEN NULL
    ELSE term
  END
  FROM to_tsquery('english',
    '''' || translate(word, E'''\\', '') || ''''
    || CASE WHEN word ~ '([[:alnum:]].*){3}' THEN ':*' ELSE '' END) AS term
$$;--> statement-breakpoint

-- A counts most and D least: title, skills, company and city, description.
CREATE FUNCTION fill_job_search() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  company text := (SELECT name FROM companies WHERE id = NEW.company_id);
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
      array_to_string(NEW.duties, ' '), array_to_string(NEW.needs, ' '))), 'D');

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
CREATE TRIGGER jobs_fill_search BEFORE INSERT OR UPDATE ON jobs
FOR EACH ROW EXECUTE FUNCTION fill_job_search();--> statement-breakpoint

-- A renamed company must be found by its new name.
CREATE FUNCTION refresh_company_jobs() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE jobs SET company_id = company_id WHERE company_id = NEW.id;
  RETURN NULL;
END
$$;--> statement-breakpoint
CREATE TRIGGER companies_refresh_search AFTER UPDATE OF name ON companies
FOR EACH ROW WHEN (OLD.name IS DISTINCT FROM NEW.name)
EXECUTE FUNCTION refresh_company_jobs();--> statement-breakpoint

-- Fill the column for jobs that were there before it.
UPDATE jobs SET company_id = company_id;
