"use client";

import {
  decideCompanyAction,
  decideJobAction,
  signInAction,
} from "@/app/admin/actions";
import type { Standing } from "@/db/schema";
import { ActionForm, TextField } from "./form";

export const AdminSignInForm = () => (
  <ActionForm action={signInAction} className="short-form">
    {(_, busy) => (
      <>
        <TextField name="name" label="Name" autoComplete="username" />
        <TextField
          name="password"
          label="Password"
          type="password"
          autoComplete="current-password"
        />
        <TextField
          name="code"
          label="Code from your authenticator app"
          hint="6 digits. Each code works once."
          autoComplete="one-time-code"
        />
        <button className="button" disabled={busy}>
          Sign in
        </button>
      </>
    )}
  </ActionForm>
);

export function CompanyDecisionForm({
  id,
  standing,
}: {
  id: string;
  standing: Standing;
}) {
  return (
    <ActionForm
      action={decideCompanyAction.bind(null, id, standing)}
      className="long-form"
    >
      {({ errors }, busy) => (
        <>
          <TextField
            name="reason"
            label="Reason"
            hint="It goes into the log. If you block the company, its team reads it too."
            error={errors.reason}
          />
          <div className="buttons">
            {standing !== "approved" && (
              <button
                className="button"
                name="decision"
                value="approved"
                disabled={busy}
              >
                {standing === "blocked" ? "Unblock and approve" : "Approve"}
              </button>
            )}
            {standing !== "blocked" && (
              <button
                className="button danger"
                name="decision"
                value="blocked"
                disabled={busy}
              >
                Block
              </button>
            )}
          </div>
        </>
      )}
    </ActionForm>
  );
}

export function JobDecisionForm({
  id,
  hidden,
  reported,
}: {
  id: string;
  hidden: boolean;
  reported: boolean;
}) {
  return (
    <ActionForm action={decideJobAction.bind(null, id)} className="long-form">
      {({ errors }, busy) => (
        <>
          <TextField
            name="reason"
            label="Reason"
            hint="It goes into the log. Only administrators read it."
            error={errors.reason}
          />
          <div className="buttons">
            <button
              className={hidden ? "button" : "button danger"}
              name="decision"
              value={hidden ? "showed_job" : "hid_job"}
              disabled={busy}
            >
              {hidden ? "Show the job again" : "Hide the job"}
            </button>
            {reported && (
              <button
                className="button second"
                name="decision"
                value="dismissed_reports"
                disabled={busy}
              >
                Close the reports only
              </button>
            )}
          </div>
        </>
      )}
    </ActionForm>
  );
}
