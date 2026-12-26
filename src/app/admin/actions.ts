"use server";

// Anyone can call these with any values. Each one asks first who is signed in.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { decideCompany, decideJob, recordEvent } from "@/admin/moderate";
import { requireAdmin, signIn, signOut } from "@/admin/session";
import { LONGEST_REASON, readStanding } from "@/admin/words";
import type { FormState } from "@/app/company/actions";
import { getDb } from "@/db";
import { wakeWorker } from "@/email/worker";
import { refresh, refreshPublicPages } from "@/lib/stored-pages";
import { oneLine, readField } from "@/lib/text";
import { isSource, sourceLabel } from "@/sources/names";
import { refreshNow } from "@/sources/refresh";

export async function signInAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const result = await signIn({
    name: oneLine(readField(form, "name")).slice(0, 100),
    password: readField(form, "password").slice(0, 200),
    code: readField(form, "code").replace(/\s/g, "").slice(0, 10),
  });
  if (result === "signed in") redirect("/admin");
  return {
    errors: {},
    message:
      result === "too many"
        ? "Too many tries. Wait 15 minutes, then try again."
        : "That did not match. Check all three, and use a new code from the app.",
  };
}

export async function signOutAction() {
  await requireAdmin();
  await signOut();
  redirect("/admin/sign-in");
}

/** The reason goes into the log, so it is never optional. */
function readReason(form: FormData) {
  const reason = oneLine(readField(form, "reason"));
  if (!reason) return { problem: "Write a reason." };
  if (reason.length > LONGEST_REASON)
    return {
      problem: `Keep the reason to ${LONGEST_REASON} characters or fewer.`,
    };
  return { reason };
}

const changed: FormState = {
  errors: {},
  message:
    "Nothing was changed, because this was decided already. Open the page again.",
};

export async function decideCompanyAction(
  id: string,
  seen: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const admin = await requireAdmin();
  const from = readStanding(seen);
  const to = readField(form, "decision");
  const { reason, problem } = readReason(form);
  if (!reason) return { errors: { reason: problem! } };
  if (!from || (to !== "approved" && to !== "blocked")) return changed;
  const { result, slug } = await decideCompany(
    getDb(),
    admin,
    String(id),
    from,
    to,
    reason,
  );
  if (result !== "done") return changed;
  wakeWorker();
  refresh(() => {
    revalidatePath(`/companies/${slug}`);
    revalidatePath("/jobs/[slug]", "page");
  });
  redirect(`/admin/companies/${id}?done=yes`);
}

export async function decideJobAction(
  id: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const admin = await requireAdmin();
  const action = readField(form, "decision");
  const { reason, problem } = readReason(form);
  if (!reason) return { errors: { reason: problem! } };
  if (
    action !== "hid_job" &&
    action !== "showed_job" &&
    action !== "dismissed_reports"
  )
    return changed;
  const { result, jobSlug, companySlug } = await decideJob(
    getDb(),
    admin,
    String(id),
    action,
    reason,
  );
  if (result !== "done") return changed;
  refreshPublicPages({ jobSlug: jobSlug!, companySlug: companySlug ?? null });
  redirect(`/admin/jobs/${id}?done=yes`);
}

export async function refreshNowAction(name: string) {
  const admin = await requireAdmin();
  const started = isSource(name) && (await refreshNow(getDb(), name));
  if (started)
    await recordEvent(getDb(), admin, "asked_for_jobs", sourceLabel(name));
  redirect(`/admin?done=${started ? "started" : "early"}`);
}
