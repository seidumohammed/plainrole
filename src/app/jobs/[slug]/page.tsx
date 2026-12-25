import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { FactLine } from "@/components/fact-line";
import { Until } from "@/components/until";
import { getDb } from "@/db";
import { getPublishedJob } from "@/db/queries";
import { contractLabel, levelLabel } from "@/lib/format";
import { jobPosting, scriptJson } from "@/lib/job-posting";

// Stored after the first visit and made again at most every ten minutes.
export const revalidate = 600;

// An empty list means: build nothing now, store each page when first asked for.
export function generateStaticParams() {
  return [];
}

// The title and the page both need the job. This asks the database once.
const findJob = cache((slug: string) => getPublishedJob(getDb(), slug));

export async function generateMetadata({
  params,
}: PageProps<"/jobs/[slug]">): Promise<Metadata> {
  const found = await findJob((await params).slug);
  if (!found) return { title: "Job not found" };
  return {
    title: `${found.job.title} at ${found.company.name}`,
    description: found.job.summary,
  };
}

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

export default async function JobPage({ params }: PageProps<"/jobs/[slug]">) {
  const found = await findJob((await params).slug);
  if (!found) notFound();
  const { job, company } = found;
  const zone = job.timeZone.split("/").at(-1)!.replaceAll("_", " ");
  const posting = jobPosting(job, company);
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
      {posting && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: scriptJson(posting) }}
        />
      )}
      <h1>{job.title}</h1>
      <p className="job-company">
        <Link href={`/companies/${company.slug}`}>{company.name}</Link>
      </p>
      <FactLine job={job} />
      {job.status === "closed" || !job.closesAt ? (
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
