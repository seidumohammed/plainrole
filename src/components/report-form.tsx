"use client";

import { reportAction } from "@/app/jobs/[slug]/report/actions";
import { reasonOptions } from "@/reports/reasons";
import { ActionForm, LongField, SelectField } from "./form";

export const ReportForm = ({ slug }: { slug: string }) => (
  <ActionForm action={reportAction.bind(null, slug)} className="long-form">
    {({ errors }, busy) => (
      <>
        <SelectField
          name="reason"
          label="What is wrong?"
          empty="Choose"
          options={reasonOptions}
          error={errors.reason}
        />
        <LongField
          name="details"
          label="What did you see?"
          hint="No account is needed, and we do not ask who you are. Please leave out names, phone numbers and bank details."
          rows={4}
          error={errors.details}
        />
        <button className="button" disabled={busy}>
          Send report
        </button>
      </>
    )}
  </ActionForm>
);
