"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { FormState } from "@/app/company/actions";
import { getDb } from "@/db";
import { discreetly } from "@/db/errors";
import { manyLines, readField, type FieldErrors } from "@/lib/text";
import { tooMany } from "@/lib/visitors";
import { addReport } from "@/reports/add";
import { LONGEST_REPORT, readReason } from "@/reports/reasons";

export async function reportAction(
  slug: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const reason = readReason(readField(form, "reason"));
  const details = manyLines(readField(form, "details"));
  const errors: FieldErrors = {};
  if (!reason) errors.reason = "Choose what is wrong.";
  if (reason === "other" && !details) errors.details = "Say what is wrong.";
  if (details.length > LONGEST_REPORT)
    errors.details = `Keep this to ${LONGEST_REPORT} characters or fewer.`;
  if (!reason || Object.keys(errors).length > 0) return { errors };
  if (tooMany("report", await headers(), 10, 3_600_000))
    return {
      errors: {},
      message:
        "Many reports came from your connection in the last hour. Please try again later.",
    };
  if (!(await discreetly(addReport(getDb(), String(slug), reason, details))))
    return { errors: {}, message: "This job is not on the site any more." };
  redirect(`/jobs/${encodeURIComponent(slug)}/report?done=yes`);
}
