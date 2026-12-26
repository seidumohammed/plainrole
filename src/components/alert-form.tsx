"use client";

import { requestAlertAction } from "@/app/alerts/actions";
import { ActionForm, SelectField, TextField } from "./form";

export const AlertForm = ({ search }: { search: string }) => (
  <ActionForm
    action={requestAlertAction.bind(null, search)}
    className="long-form"
  >
    {({ errors }, busy) => (
      <>
        <TextField
          name="email"
          type="email"
          label="Your email address"
          autoComplete="email"
          maxLength={254}
          error={errors.email}
        />
        <SelectField
          name="every"
          label="How often"
          value="1"
          options={[
            { value: "1", label: "Once a day, when there are new jobs" },
            { value: "7", label: "Once a week, when there are new jobs" },
          ]}
          error={errors.every}
        />
        <button className="button" disabled={busy}>
          Send me a link to confirm
        </button>
      </>
    )}
  </ActionForm>
);
