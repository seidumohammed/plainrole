import Link from "next/link";
import type { ListedJob } from "@/db/search";
import { FactLine } from "./fact-line";

export function JobItem({
  job,
  soon,
  showCompany = true,
}: {
  job: ListedJob;
  soon?: string | null;
  showCompany?: boolean;
}) {
  return (
    <article className="job">
      <h3>
        <Link href={`/jobs/${job.slug}`}>{job.title}</Link>
      </h3>
      {showCompany && (
        <p className="quiet">
          {job.companySlug ? (
            <Link href={`/companies/${job.companySlug}`}>
              {job.companyName}
            </Link>
          ) : (
            `${job.companyName}, from Himalayas`
          )}
        </p>
      )}
      <FactLine job={job} soon={soon} />
    </article>
  );
}
