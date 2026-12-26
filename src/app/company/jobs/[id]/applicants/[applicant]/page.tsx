import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  cancelTimeAction,
  removeNoteAction,
  stopEmailAction,
} from "@/app/company/actions";
import { stepLabel } from "@/applications/steps";
import { getApplicant } from "@/company/applicants";
import { can } from "@/company/roles";
import { requireMember } from "@/company/session";
import { getTemplates } from "@/company/templates";
import { MoveForm, NoteForm, TimeForm } from "@/components/applicant-forms";
import { ApplicantList } from "@/components/applicant-list";
import { EmailLine } from "@/components/email-line";
import { getDb } from "@/db";
import { formatMoment, formatTime } from "@/lib/format";

// The name stays out of the title, which browsers keep in their history.
export const metadata: Metadata = { title: "Applicant" };

const done: Record<string, string> = {
  moved: "Moved.",
  changed:
    "Nothing was changed, because a colleague moved this person while you were deciding. Read the history below, then decide again.",
  note: "Note saved.",
  removed: "Note removed.",
  time: "Time saved.",
  cancelled: "Time cancelled.",
  stopped: "That email will not be sent.",
  "too-many": "Nothing was changed. This person was sent too many emails.",
};

export default async function ApplicantPage({
  params,
  searchParams,
}: PageProps<"/company/jobs/[id]/applicants/[applicant]">) {
  const member = await requireMember();
  const { id: jobId, applicant } = await params;
  const person = await getApplicant(getDb(), member, applicant);
  if (!person || person.jobId !== jobId) notFound();
  const { id, step, history, time } = person;
  const decides = can(member.role, "move applicants");
  const templates = decides ? await getTemplates(getDb(), member) : null;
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

        {(step === "call" || step === "interview") && (
          <>
            <h2>Time for the {stepLabel[step].toLowerCase()}</h2>
            {time ? (
              <>
                <p>
                  <strong>{formatTime(time.startsAt, time.timeZone)}</strong>
                  <br />
                  {time.place}
                </p>
                <EmailLine email={time.email} />
              </>
            ) : (
              <p>No time is set.</p>
            )}
            {decides && (
              <>
                <details open={!time}>
                  <summary>{time ? "Change the time" : "Set a time"}</summary>
                  <TimeForm
                    key={time?.id ?? "none"}
                    {...{ jobId, id }}
                    seen={time?.id ?? null}
                    day={time?.day}
                    time={time?.time}
                    timeZone={time?.timeZone ?? person.jobTimeZone}
                    place={time?.place}
                  />
                </details>
                {time && (
                  <form
                    action={cancelTimeAction.bind(null, jobId, id, time.id)}
                  >
                    <button className="link-button">Cancel this time</button>
                  </form>
                )}
              </>
            )}
          </>
        )}

        <h2>Decide</h2>
        {templates ? (
          // A new key empties the form once a move has gone through.
          <MoveForm
            key={history.length}
            {...{ jobId, id, step, templates }}
            stepKnown={person.stepKnown}
            company={member.companyName}
            details={{
              name: person.name,
              job: person.jobTitle,
              company: member.companyName,
            }}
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
                {event.kind === "note" && " wrote a note"}
                {event.kind === "set_time" && " set a time"}
                {event.kind === "cancelled_time" && " cancelled the time"},{" "}
                {formatMoment(event.createdAt)}
              </p>
              {event.note && <p className="note">{event.note}</p>}
              <EmailLine email={event.email} />
              {decides &&
                event.email?.status === "waiting" &&
                event.email.attempts === 0 && (
                  <form action={stopEmailAction.bind(null, jobId, id)}>
                    <button className="link-button">Do not send it</button>
                  </form>
                )}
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
