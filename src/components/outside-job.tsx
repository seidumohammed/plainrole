import type { ReactNode } from "react";
import type { Job } from "@/db/schema";
import {
  contractLabel,
  countryList,
  formatDate,
  levelLabel,
} from "@/lib/format";
import { findKind } from "@/lib/categories";
import { sourceLabel, sourceLicence } from "@/sources/names";
import { FactLine } from "./fact-line";
import { Until } from "./until";

/** The plain lines of a description as headings, lists and paragraphs. */
function Description({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let points: string[] = [];
  const endList = () => {
    if (points.length > 0)
      parts.push(
        <ul key={parts.length}>
          {points.map((point, n) => (
            <li key={n}>{point}</li>
          ))}
        </ul>,
      );
    points = [];
  };
  for (const line of text.split("\n")) {
    if (line.startsWith("- ")) {
      points.push(line.slice(2));
      continue;
    }
    endList();
    parts.push(
      line.startsWith("## ") ? (
        <h2 key={parts.length}>{line.slice(3)}</h2>
      ) : (
        <p key={parts.length}>{line}</p>
      ),
    );
  }
  endList();
  return parts;
}

/** A real job from another site. People apply there, and not on Plainrole. */
export function OutsideJob({
  job,
  title: Title = "h1",
}: {
  job: Job;
  title?: "h1" | "h3";
}) {
  const platform = sourceLabel(job.source!);
  const licence = sourceLicence(job.source!);
  const closed = (
    <p className="closed-note">
      <strong>This job has closed.</strong>
    </p>
  );
  return (
    <article className="job-page">
      <Title>{job.title}</Title>
      <p className="job-company">
        {job.employer}, from{" "}
        <a href={job.applyUrl!} rel="nofollow">
          {platform}
        </a>
      </p>
      <FactLine job={job} />
      {job.status !== "open" ? (
        closed
      ) : (
        <Until moment={job.closesAt!.toISOString()} after={closed}>
          <p>
            <a className="button" href={job.applyUrl!} rel="nofollow">
              Apply on {platform}
            </a>
          </p>
          <p className="quiet">
            You leave Plainrole to apply. The job can close before the date
            above. Never pay for a job, and never send bank details or identity
            documents before you know who is asking.
          </p>
        </Until>
      )}
      <div className="job-body">
        <div>
          <Description text={job.description!} />
          {licence && (
            <p className="quiet">
              Contains public sector information licensed under the{" "}
              <a href={licence.link}>{licence.name}</a>.
            </p>
          )}
        </div>
        <aside aria-label="More about this job">
          <dl className="details">
            <dt>Kind of work</dt>
            <dd>{findKind(job.kind!)?.label ?? "Other work"}</dd>
            {!job.country && (
              <>
                <dt>Who can apply</dt>
                <dd>
                  {job.workplace === "remote_worldwide"
                    ? "People in any country"
                    : `People in ${countryList(job.remoteCountries)}`}
                </dd>
              </>
            )}
            {job.contract && (
              <>
                <dt>Contract</dt>
                <dd>{contractLabel[job.contract]}</dd>
              </>
            )}
            {job.level && (
              <>
                <dt>Level</dt>
                <dd>{levelLabel[job.level]}</dd>
              </>
            )}
            <dt>Last checked</dt>
            <dd>{formatDate(job.checkedAt!.toISOString().slice(0, 10))}</dd>
          </dl>
        </aside>
      </div>
    </article>
  );
}
