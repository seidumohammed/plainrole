import Link from "next/link";
import type { Company, Job } from "@/db/schema";
import { contractLabel, levelLabel } from "@/lib/format";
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
export function JobArticle({ job, company }: { job: Job; company: Company }) {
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
      <h1>{job.title}</h1>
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
        </Until>
      )}

      <div className="job-body">
        <div>
          <p className="lead">{job.summary}</p>
          <Points title="What you will do" items={job.duties} />
          <Points title="What you need" items={job.needs} />
          <Points title="What you get" items={job.benefits} />
        </div>
        <aside aria-label="More about this job">
          <h2>How we decide</h2>
          <ol>
            {job.hiringSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <dl className="details">
            <dt>Contract</dt>
            <dd>{contractLabel[job.contract]}</dd>
            <dt>Level</dt>
            <dd>{levelLabel[job.level]}</dd>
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
