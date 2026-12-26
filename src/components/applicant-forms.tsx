"use client";

import { addNoteAction, moveApplicantAction } from "@/app/company/actions";
import {
  MINUTES_BEFORE_SHOWN,
  stepForApplicant,
  stepLabel,
  STEPS,
} from "@/applications/steps";
import type { Step } from "@/db/schema";
import { ActionForm, LongField, SelectField } from "./form";

type Ids = { jobId: string; id: string };

export function MoveForm({
  jobId,
  id,
  step,
  company,
}: Ids & { step: Step; company: string }) {
  return (
    <ActionForm
      action={moveApplicantAction.bind(null, jobId, id, step)}
      className="move-form"
    >
      {({ errors }, busy) => (
        <>
          <SelectField
            name="step"
            label="Move to"
            empty="Choose a step"
            options={STEPS.filter((one) => one !== step).map((value) => ({
              value,
              label: stepLabel[value],
            }))}
            error={errors.step}
          />
          <button className="button" disabled={busy}>
            Move
          </button>
          <details>
            <summary>What the applicant sees</summary>
            <p>
              Their private page changes {MINUTES_BEFORE_SHOWN} minutes after a
              move. If you move them back before then, they never see it.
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
