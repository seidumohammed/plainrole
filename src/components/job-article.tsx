import Link from "next/link";
import type { Company, Job } from "@/db/schema";
import { findKind } from "@/lib/categories";
import { contractLabel, countryList, levelLabel } from "@/lib/format";
import { FactLine } from "./fact-line";
import { Until } from "./until";

function Points({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <section>
      <h2>{title}</h2>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

/** A whole job, as visitors see it. The company area shows it as a preview. */
export function JobArticle({
  job,
  company,
  canApply = false,
  title: Title = "h1",
}: {
  job: Job;
  company: Company;
  canApply?: boolean;
  /** "h3" where the page has a main heading of its own. */
  title?: "h1" | "h3";
}) {
  const zone = job.timeZone.split("/").at(-1)!.replaceAll("_", " ");
  const closed = (
    <p className="closed-note">
      <strong>This job has closed.</strong> See{" "}
      <Link href={`/companies/${company.slug}`}>
        other jobs at {company.name}
      </Link>
      .
    </p>
  );

  return (
    <article className="job-page">
      <Title>{job.title}</Title>
      <p className="job-company">
        <Link href={`/companies/${company.slug}`}>{company.name}</Link>
      </p>
      <FactLine job={job} />
      {job.status === "draft" ? null : job.status === "closed" ||
        !job.closesAt ? (
        closed
      ) : (
        <Until moment={job.closesAt.toISOString()} after={closed}>
          <p className="quiet">
            Open until midnight at the end of the closing date, {zone} time.
          </p>
          {canApply && (
            <p>
              <Link className="button" href={`/jobs/${job.slug}/apply`}>
                Apply for this job
              </Link>
            </p>
          )}
        </Until>
      )}

      <div className="job-body">
        <div>
          <p className="lead">{job.summary}</p>
          <Points title="What you will do" items={job.duties} />
          <Points title="What you need" items={job.needs} />
          <Points title="What you get" items={job.benefits} />
          <Points title="What we ask when you apply" items={job.questions} />
        </div>
        <aside aria-label="More about this job">
          <h2>How we decide</h2>
          <ol>
            {job.hiringSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <dl className="details">
            {job.kind && (
              <>
                <dt>Kind of work</dt>
                <dd>{findKind(job.kind)?.label}</dd>
              </>
            )}
            {job.remoteCountries.length > 3 && (
              <>
                <dt>Who can apply</dt>
                <dd>People in {countryList(job.remoteCountries)}</dd>
              </>
            )}
            {job.contract && (
              <>
                <dt>Contract</dt>
                <dd>{contractLabel[job.contract]}</dd>
              </>
            )}
            <dt>Level</dt>
            <dd>{levelLabel[job.level!]}</dd>
            {job.skills.length > 0 && (
              <>
                <dt>Skills</dt>
                <dd>{job.skills.join(", ")}</dd>
              </>
            )}
          </dl>
          <h2>About {company.name}</h2>
          <p>{company.tagline}</p>
        </aside>
      </div>
    </article>
  );
}
