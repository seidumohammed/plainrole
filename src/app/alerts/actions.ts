"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  alertQuery,
  confirmAlert,
  filtersOf,
  FREQUENCIES,
  requestAlert,
  stopAlert,
} from "@/alerts/alerts";
import { readAlertLink } from "@/alerts/links";
import type { FormState } from "@/app/company/actions";
import { getDb } from "@/db";
import { discreetly } from "@/db/errors";
import { wakeWorker } from "@/email/worker";
import { alertsAreOpen } from "@/lib/settings";
import { readField, type FieldErrors } from "@/lib/text";
import { tooMany } from "@/lib/visitors";

export async function requestAlertAction(
  search: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  if (!alertsAreOpen()) redirect("/jobs");
  const query = alertQuery(filtersOf(String(search)));
  if (!query) redirect("/jobs");
  const email = readField(form, "email").trim();
  const every = FREQUENCIES.find(
    (days) => String(days) === readField(form, "every"),
  );
  const errors: FieldErrors = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    errors.email = "Enter an email address, such as name@example.com.";
  if (!every) errors.every = "Choose how often.";
  if (!every || errors.email) return { errors };
  if (tooMany("alert", await headers(), 10, 3_600_000))
    return {
      errors: {},
      message:
        "Many alerts were asked for from your connection in the last hour. Please try again later.",
    };
  await discreetly(requestAlert(getDb(), email, query, every));
  wakeWorker();
  redirect("/alerts/new?sent=yes");
}

const address = (code: string) => `/alerts/${encodeURIComponent(code)}`;

export async function confirmAlertAction(code: string) {
  const id = alertsAreOpen() ? readAlertLink(String(code)) : null;
  if (!id) redirect(address(code));
  const result = await discreetly(confirmAlert(getDb(), id));
  redirect(`${address(code)}?done=${result === "too many" ? "full" : "yes"}`);
}

/** Works when alerts are switched off too, so anybody can always leave. */
export async function stopAlertAction(code: string) {
  const id = readAlertLink(String(code));
  if (id) await stopAlert(getDb(), id);
  redirect(`${address(code)}?done=stopped`);
}
