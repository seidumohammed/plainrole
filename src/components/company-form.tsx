"use client";

import type { FormState } from "@/app/company/actions";
import type { CompanyValues } from "@/lib/company-form";
import type { Option } from "@/lib/places";
import { ActionForm, LongField, SelectField, TextField } from "./form";

export function CompanyForm({
  action,
  company,
  countries,
  button,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  company?: CompanyValues;
  countries: Option[];
  button: string;
}) {
  return (
    <ActionForm action={action} className="long-form">
      {({ errors }, busy) => {
        const field = (name: keyof CompanyValues) => ({
          name,
          value: company?.[name],
          error: errors[name],
        });
        return (
          <>
            <TextField {...field("name")} label="Company name" />
            <TextField
              {...field("industry")}
              label="Industry"
              hint="Such as Accounting or Hospitality."
            />
            <TextField {...field("tagline")} label="What you do, in one line" />
            <LongField
              {...field("about")}
              label="About the company"
              hint="Up to 1,500 characters."
              rows={5}
            />
            <TextField
              {...field("teamSize")}
              label="Team size"
              hint="Such as 40 people."
            />
            <div className="pair">
              <TextField {...field("city")} label="City of the main office" />
              <SelectField
                {...field("country")}
                label="Country"
                empty="Choose"
                options={countries}
              />
            </div>
            <TextField
              {...field("website")}
              label="Website"
              hint="Optional. It helps us to check your company. Visitors do not see it."
            />
            <div className="buttons">
              <button className="button" disabled={busy}>
                {button}
              </button>
            </div>
          </>
        );
      }}
    </ActionForm>
  );
}
