"use client";

import { useEffect } from "react";
import { saveJobAction } from "@/app/company/actions";
import type { Job } from "@/db/schema";
import { kindOptions } from "@/lib/categories";
import { CONTRACTS, HOURS, LEVELS, PERIODS, WORKPLACES } from "@/lib/filters";
import {
  contractLabel,
  hoursLabel,
  levelLabel,
  perPeriod,
  workplaceLabel,
} from "@/lib/format";
import type { Option } from "@/lib/places";
import { ActionForm, LongField, SelectField, TextField } from "./form";

const options = <T extends string>(
  values: readonly T[],
  labels: Record<T, string>,
): Option[] => values.map((value) => ({ value, label: labels[value] }));

export function JobForm({
  id,
  version,
  status,
  start,
  countries,
  currencies,
  timeZones,
}: {
  id: string | null;
  version: number;
  status: Job["status"];
  /** What each field shows at first. */
  start: Record<string, string>;
  countries: Option[];
  currencies: string[];
  timeZones: Option[];
}) {
  const zone = start.timeZone;
  useEffect(() => {
    const field = document.getElementById("timeZone") as HTMLSelectElement;
    if (!zone && !field.value)
      field.value = Intl.DateTimeFormat().resolvedOptions().timeZone;
  }, [zone]);
  return (
    <ActionForm
      action={saveJobAction.bind(null, id, version)}
      className="long-form"
    >
      {({ errors }, busy) => {
        const field = (name: string) => ({
          name,
          value: start[name],
          error: errors[name],
        });
        return (
          <>
            <fieldset>
              <legend>The job</legend>
              <TextField {...field("title")} label="Job title" />
              <LongField
                {...field("summary")}
                label="Summary"
                hint="One or two sentences, up to 500 characters."
                rows={3}
              />
              <SelectField
                {...field("kind")}
                label="Kind of work"
                hint="People use this to find the job."
                empty="Choose"
                options={kindOptions}
              />
              <div className="pair">
                <SelectField
                  {...field("contract")}
                  label="Contract"
                  options={options(CONTRACTS, contractLabel)}
                />
                <SelectField
                  {...field("level")}
                  label="Level"
                  options={options(LEVELS, levelLabel)}
                />
              </div>
            </fieldset>

            <fieldset>
              <legend>The four facts</legend>
              <p className="quiet">
                Every public job shows these first. A draft may leave them
                empty.
              </p>
              <div className="pair">
                <TextField
                  {...field("payMin")}
                  label="Lowest pay"
                  inputMode="decimal"
                />
                <TextField
                  {...field("payMax")}
                  label="Highest pay"
                  hint="Leave empty if it is one amount."
                  inputMode="decimal"
                />
                <SelectField
                  {...field("currency")}
                  label="Currency"
                  options={currencies.map((value) => ({ value, label: value }))}
                />
                <SelectField
                  {...field("payPeriod")}
                  label="Paid for"
                  empty="Choose"
                  options={options(PERIODS, perPeriod)}
                />
                <SelectField
                  {...field("workplace")}
                  label="Where the work happens"
                  empty="Choose"
                  options={options(WORKPLACES, workplaceLabel)}
                />
                <SelectField
                  {...field("hours")}
                  label="Hours"
                  empty="Choose"
                  options={options(HOURS, hoursLabel)}
                />
                <TextField
                  {...field("city")}
                  label="City"
                  hint="Leave empty for a remote job."
                />
                <SelectField
                  {...field("country")}
                  label="Country"
                  hint="Leave empty for a remote job."
                  empty="Choose"
                  options={countries}
                />
                <TextField
                  {...field("closesOn")}
                  label="Last day to apply"
                  hint="Closes at midnight when this day ends."
                  type="date"
                />
                <SelectField
                  {...field("timeZone")}
                  label="Time zone of that midnight"
                  hint="Usually where the job is."
                  empty="Choose"
                  options={timeZones}
                />
              </div>
              <LongField
                {...field("remoteCountries")}
                label="Countries a remote worker can live in"
                hint="One on each line, such as Ghana. Only for “Remote, in some countries”."
                rows={3}
              />
            </fieldset>

            <fieldset>
              <legend>The rest</legend>
              <LongField
                {...field("duties")}
                label="What they will do"
                hint="One on each line."
                rows={5}
              />
              <LongField
                {...field("needs")}
                label="What they need"
                hint="One on each line."
                rows={5}
              />
              <LongField
                {...field("benefits")}
                label="What they get"
                hint="One on each line. You can leave this empty."
                rows={4}
              />
              <LongField
                {...field("hiringSteps")}
                label="How you decide"
                hint="Each step on its own line, such as a call or an interview."
                rows={3}
              />
              <TextField
                {...field("skills")}
                label="Skills"
                hint="Separate them with commas. Search uses these."
              />
              <LongField
                {...field("questions")}
                label="Questions for applicants"
                hint="One on each line, up to 5. You get their CV as well, so you can leave this empty. Do not ask about health, religion, family or ethnic group."
                rows={3}
              />
            </fieldset>

            <div className="buttons">
              <button
                className="button"
                name="publish"
                value="yes"
                disabled={busy}
              >
                {status === "open" ? "Save changes" : "Save and publish"}
              </button>
              {status === "draft" && (
                <button
                  className="button second"
                  name="publish"
                  value="no"
                  disabled={busy}
                >
                  Save draft
                </button>
              )}
            </div>
          </>
        );
      }}
    </ActionForm>
  );
}
