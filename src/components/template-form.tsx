"use client";

import { saveTemplateAction } from "@/app/company/actions";
import type { EmailedStep } from "@/applications/templates";
import { ActionForm, LongField } from "./form";

export const TemplateForm = ({
  step,
  label,
  words,
}: {
  step: EmailedStep;
  label: string;
  words: string;
}) => (
  <ActionForm
    action={saveTemplateAction.bind(null, step)}
    className="long-form"
  >
    {({ errors }, busy) => (
      <>
        <LongField
          name={step}
          label={label}
          rows={9}
          value={words}
          error={errors[step]}
        />
        <button className="button" disabled={busy}>
          Save
        </button>{" "}
        <button
          className="link-button"
          name="usual"
          value="yes"
          disabled={busy}
        >
          Use our usual words
        </button>
      </>
    )}
  </ActionForm>
);
