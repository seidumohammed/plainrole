import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { removeNoteAction } from "@/app/company/actions";
import { stepLabel } from "@/applications/steps";
import { getApplicant } from "@/company/applicants";
import { can } from "@/company/roles";
import { requireMember } from "@/company/session";
import { MoveForm, NoteForm } from "@/components/applicant-forms";
import { ApplicantList } from "@/components/applicant-list";
import { getDb } from "@/db";
import { formatMoment } from "@/lib/format";

// The name stays out of the title, which browsers keep in their history.
export const metadata: Metadata = { title: "Applicant" };

const done: Record<string, string> = {
  moved: "Moved.",
  changed:
    "Nothing was changed, because a colleague moved this person while you were deciding. Read the history below, then decide again.",
  note: "Note saved.",
  removed: "Note removed.",
};

export default async function ApplicantPage({
  params,
  searchParams,
}: PageProps<"/company/jobs/[id]/applicants/[applicant]">) {
  const member = await requireMember();
  const { id: jobId, applicant } = await params;
  const person = await getApplicant(getDb(), member, applicant);
  if (!person || person.jobId !== jobId) notFound();
  const { id, step, history } = person;
  const message = done[String((await searchParams).done)];
  return (
    <div className="review">
      <ApplicantList {...{ member, jobId, step }} shown={id} />
      <div className="applicant">
        {message && (
          <p className="message" role="status">
            {message}
          </p>
        )}
        <h1>{person.name}</h1>
        <p className="job-company">
          {stepLabel[step]}, for{" "}
          <Link href={`/company/jobs/${jobId}`}>{person.jobTitle}</Link>
        </p>
        <dl className="details across">
          <div>
            <dt>Email</dt>
            <dd>
              <a href={`mailto:${person.email}`}>{person.email}</a>
            </dd>
          </div>
          {person.phone && (
            <div>
              <dt>Phone</dt>
              <dd>{person.phone}</dd>
            </div>
          )}
          <div>
            <dt>Applied</dt>
            <dd>{formatMoment(person.confirmedAt!)}</dd>
          </div>
        </dl>

        {person.fileStatus === "clean" ? (
          <form
            className="open-cv"
            action={`/api/applicants/${id}/cv`}
            method="post"
          >
            <button className="button">Download CV</button>
            <span className="quiet">
              {person.fileName}. Your name is added to the history.
            </span>
          </form>
        ) : (
          <p className="message">
            {person.fileStatus
              ? "The CV is being checked for viruses. This usually takes a few minutes."
              : "The CV did not pass the virus check, so it was deleted. We have asked the applicant for another."}
          </p>
        )}

        {person.answers.length > 0 && (
          <>
            <h2>Answers</h2>
            <dl className="answers">
              {person.answers.map(({ question, answer }, n) => (
                <div key={n}>
                  <dt>{question}</dt>
                  <dd>{answer}</dd>
                </div>
              ))}
            </dl>
          </>
        )}

        <h2>Decide</h2>
        {can(member.role, "move applicants") ? (
          // A new key empties the form once a move has gone through.
          <MoveForm
            key={history.length}
            {...{ jobId, id, step }}
            company={member.companyName}
          />
        ) : (
          <p>
            A recruiter or the owner moves applicants. Write a note to tell them
            what you think.
          </p>
        )}

        <h2>Notes and history</h2>
        <NoteForm key={`note ${history.length}`} {...{ jobId, id }} />
        <ol className="plain-list history">
          {history.map((event) => (
            <li key={event.id}>
              <p className="quiet">
                <strong>{event.userName}</strong>
                {event.kind === "moved" &&
                  ` moved this person from ${stepLabel[event.fromStep!]} to ${stepLabel[event.toStep!]}`}
                {event.kind === "opened_cv" && " downloaded the CV"}
                {event.kind === "note" && " wrote a note"},{" "}
                {formatMoment(event.createdAt)}
              </p>
              {event.note && <p className="note">{event.note}</p>}
              {event.kind === "note" && event.userId === member.userId && (
                <form action={removeNoteAction.bind(null, jobId, id, event.id)}>
                  <button className="link-button">Remove this note</button>
                </form>
              )}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
