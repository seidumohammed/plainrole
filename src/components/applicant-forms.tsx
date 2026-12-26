"use client";

import { useState } from "react";
import {
  addNoteAction,
  moveApplicantAction,
  setTimeAction,
} from "@/app/company/actions";
import {
  LONGEST_PLACE,
  MINUTES_BEFORE_SHOWN,
  stepForApplicant,
  stepLabel,
  STEPS,
} from "@/applications/steps";
import { fillIn, type EmailedStep } from "@/applications/templates";
import type { Step } from "@/db/schema";
import { timeZoneOptions } from "@/lib/places";
import { ActionForm, LongField, SelectField, TextField } from "./form";

type Ids = { jobId: string; id: string };

export function MoveForm({
  jobId,
  id,
  step,
  stepKnown,
  company,
  details,
  templates,
}: Ids & {
  step: Step;
  /** The step the applicant has been told of. */
  stepKnown: Step;
  company: string;
  details: { name: string; job: string; company: string };
  templates: Record<EmailedStep, string>;
}) {
  const [to, setTo] = useState<Step | "">("");
  const [words, setWords] = useState("");
  // Null until the box is ticked or cleared by hand.
  const [ticked, setTicked] = useState<boolean | null>(null);
  // News of a step they already know would only confuse them.
  const send = ticked ?? to !== stepKnown;
  const choose = (value: Step | "") => {
    setTo(value);
    setTicked(null);
    setWords(value && value !== "new" ? fillIn(templates[value], details) : "");
  };
  return (
    <ActionForm
      action={moveApplicantAction.bind(null, jobId, id, step)}
      className="move-form"
    >
      {({ errors }, busy) => (
        <>
          <div className="entry">
            <label htmlFor="step">Move to</label>
            <select
              id="step"
              name="step"
              value={to}
              onChange={(e) => choose(e.target.value as Step | "")}
              aria-invalid={errors.step ? true : undefined}
              aria-describedby={errors.step ? "step-error" : undefined}
            >
              <option value="">Choose a step</option>
              {STEPS.filter((one) => one !== step).map((one) => (
                <option key={one} value={one}>
                  {stepLabel[one]}
                </option>
              ))}
            </select>
            {errors.step && (
              <p className="error" id="step-error">
                {errors.step}
              </p>
            )}
          </div>
          {to && to !== "new" && (
            <>
              <label className="choice">
                <input
                  type="checkbox"
                  name="email"
                  value="yes"
                  checked={send}
                  onChange={(e) => setTicked(e.target.checked)}
                />
                <span>Email the applicant</span>
              </label>
              {send && (
                <div className="entry">
                  <label htmlFor="words">The email</label>
                  <p className="hint quiet" id="words-hint">
                    It goes {MINUTES_BEFORE_SHOWN} minutes after the move. Their
                    answer comes to your own email address.
                  </p>
                  <textarea
                    id="words"
                    name="words"
                    rows={9}
                    value={words}
                    onChange={(e) => setWords(e.target.value)}
                    aria-invalid={errors.words ? true : undefined}
                    aria-describedby={
                      errors.words ? "words-hint words-error" : "words-hint"
                    }
                  />
                  {errors.words && (
                    <p className="error" id="words-error">
                      {errors.words}
                    </p>
                  )}
                </div>
              )}
            </>
          )}
          <noscript>
            <p>Without scripts, a move sends no email.</p>
          </noscript>
          <button className="button" disabled={busy}>
            Move
          </button>
          <details>
            <summary>What the applicant sees</summary>
            <p>
              Their private page changes {MINUTES_BEFORE_SHOWN} minutes after a
              move. If you move them back before then, they never see it, and
              the email is not sent.
            </p>
            <dl className="role-help">
              {STEPS.map((one) => (
                <div key={one}>
                  <dt>{stepLabel[one]}</dt>
                  <dd>{stepForApplicant(one, company)}</dd>
                </div>
              ))}
            </dl>
          </details>
        </>
      )}
    </ActionForm>
  );
}

export function TimeForm({
  jobId,
  id,
  seen,
  day,
  time,
  timeZone,
  place,
}: Ids & {
  seen: string | null;
  day?: string;
  time?: string;
  timeZone: string;
  place?: string;
}) {
  return (
    <ActionForm
      action={setTimeAction.bind(null, jobId, id, seen)}
      className="move-form"
    >
      {({ errors }, busy) => (
        <>
          <div className="pair">
            <TextField
              name="day"
              type="date"
              label="Day"
              value={day}
              error={errors.day}
            />
            <TextField
              name="time"
              type="time"
              label="Time"
              value={time}
              error={errors.time}
            />
          </div>
          <SelectField
            name="timeZone"
            label="Time zone"
            value={timeZone}
            options={timeZoneOptions()}
            error={errors.timeZone}
          />
          <TextField
            name="place"
            label="Where"
            hint="An address, a video link or a phone number. The applicant sees this."
            maxLength={LONGEST_PLACE}
            value={place}
            error={errors.place}
          />
          <button className="button" disabled={busy}>
            {seen ? "Change the time" : "Set the time"}
          </button>
          <p className="quiet">
            The applicant gets an email {MINUTES_BEFORE_SHOWN} minutes after
            this, and a reminder the day before.
          </p>
        </>
      )}
    </ActionForm>
  );
}

export function NoteForm({ jobId, id }: Ids) {
  return (
    <ActionForm action={addNoteAction.bind(null, jobId, id)}>
      {({ errors }, busy) => (
        <>
          <LongField
            name="note"
            label="Add a note"
            hint="Everyone who can open this application can read it. Write only what you would be happy for the applicant to read."
            rows={3}
            error={errors.note}
          />
          <button className="button second" disabled={busy}>
            Save note
          </button>
        </>
      )}
    </ActionForm>
  );
}
