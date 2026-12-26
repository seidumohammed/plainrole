import Link from "next/link";
import { stepLabel, STEPS } from "@/applications/steps";
import { countSteps, listApplicants, PAGE_SIZE } from "@/company/applicants";
import type { Member } from "@/company/roles";
import { getDb } from "@/db";
import type { Step } from "@/db/schema";
import { dayIn, formatDate } from "@/lib/format";

/** The steps of one job with their counts, and the people at one of them. */
export async function ApplicantList({
  member,
  jobId,
  step,
  page = 1,
  shown,
}: {
  member: Member;
  jobId: string;
  step: Step;
  page?: number;
  shown?: string;
}) {
  const counts = await countSteps(getDb(), member, jobId);
  const people = await listApplicants(getDb(), member, jobId, step, page);
  const pages = Math.max(1, Math.ceil((counts[step] ?? 0) / PAGE_SIZE));
  const address = (to: Step, number = 1) =>
    `/company/jobs/${jobId}/applicants?step=${to}${number > 1 ? `&page=${number}` : ""}`;
  return (
    <div className="applicant-list">
      <nav aria-label="Steps">
        <ul className="steps">
          {STEPS.map((one) => (
            <li key={one}>
              <Link
                href={address(one)}
                aria-current={one === step ? "true" : undefined}
              >
                {stepLabel[one]}{" "}
                <span className="found">{counts[one] ?? 0}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <h2 className="sr-only">{stepLabel[step]}</h2>
      {people.length === 0 ? (
        <p>Nobody is at this step.</p>
      ) : (
        <ul className="plain-list people">
          {people.map((person) => (
            <li key={person.id}>
              <Link
                href={`/company/jobs/${jobId}/applicants/${person.id}`}
                aria-current={person.id === shown ? "page" : undefined}
              >
                {person.name}
              </Link>
              <span className="quiet">
                {formatDate(dayIn("UTC", person.confirmedAt!))}
              </span>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav className="pager" aria-label="Pages of applicants">
          {page > 1 ? (
            <Link href={address(step, page - 1)}>Previous</Link>
          ) : (
            <span />
          )}
          <span>
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Link href={address(step, page + 1)}>Next</Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
