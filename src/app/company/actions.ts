"use server";

// Anyone can call these with any values, not only our own forms. Each one asks
// who is signed in, and the functions it calls check the role again.

import { setTimeout as wait } from "node:timers/promises";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import {
  addJob,
  chooseManagers,
  closeJob,
  copyJob,
  deleteDraft,
  saveJob,
} from "@/company/jobs";
import { readRole } from "@/company/roles";
import { currentUser, orNotFound, requireMember } from "@/company/session";
import {
  acceptInvitation,
  cancelInvitation,
  changeMember,
  invite,
  saveCompany,
  startCompany,
} from "@/company/team";
import { getDb } from "@/db";
import { wakeWorker } from "@/email/worker";
import { readCompanyForm } from "@/lib/company-form";
import { readJobForm } from "@/lib/job-form";
import { readField, type FieldErrors } from "@/lib/text";

export type FormState = {
  errors: FieldErrors;
  message?: string;
};

/** Longer than making a page can take: no query may run for over 5 seconds. */
const SLOWEST_PAGE = 8_000;

/**
 * Throws stored pages away twice: now, and a little later. A page that was
 * being made during the change can hold the old facts, and would be stored
 * just after the first time.
 */
function refresh(pages: () => void) {
  pages();
  after(async () => {
    await wait(SLOWEST_PAGE);
    pages();
  });
}

const refreshPublicPages = (parts: { jobSlug: string; companySlug: string }) =>
  refresh(() => {
    revalidatePath(`/jobs/${parts.jobSlug}`);
    revalidatePath(`/companies/${parts.companySlug}`);
  });

const problems = {
  missing: "This job no longer exists.",
  closed: "This job has closed, so it cannot be changed. Copy it instead.",
  changed:
    "Somebody else saved this job after you opened it. Your changes are still here but are not saved. Open the job in another tab to see the newer version, then decide what to keep.",
  "company incomplete":
    "Fill in the company details before publishing. Every job page shows them. You can save this as a draft first.",
};

export async function saveJobAction(
  id: string | null,
  version: number,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const member = await requireMember("edit jobs");
  const publish = readField(form, "publish") === "yes";
  const { values, errors } = readJobForm(form, {
    complete: publish,
    now: new Date(),
  });
  if (Object.keys(errors).length > 0) return { errors };
  const db = getDb();
  const saved =
    id === null
      ? await addJob(db, member, values, publish)
      : await saveJob(
          db,
          member,
          String(id),
          Number.isInteger(version) ? version : 0,
          values,
          publish,
        );
  if (saved.result !== "saved")
    return { errors: {}, message: problems[saved.result] };
  if (publish) refreshPublicPages(saved);
  redirect(`/company/jobs/${saved.id}?done=${publish ? "public" : "draft"}`);
}

export async function closeJobAction(id: string) {
  const member = await requireMember("edit jobs");
  const closed = await closeJob(getDb(), member, String(id));
  if (closed) refreshPublicPages(closed);
  redirect(`/company/jobs/${encodeURIComponent(id)}?done=closed`);
}

export async function copyJobAction(id: string) {
  const member = await requireMember("edit jobs");
  const copy = await copyJob(getDb(), member, String(id));
  redirect(copy ? `/company/jobs/${copy}/edit` : "/company");
}

export async function deleteDraftAction(id: string) {
  const member = await requireMember("edit jobs");
  await deleteDraft(getDb(), member, String(id));
  redirect("/company");
}

export async function chooseManagersAction(id: string, form: FormData) {
  const member = await requireMember("edit jobs");
  const chosen = form.getAll("manager").map(String);
  await chooseManagers(getDb(), member, String(id), chosen);
  redirect(`/company/jobs/${encodeURIComponent(id)}?done=managers`);
}

export async function startCompanyAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  const { values, errors } = readCompanyForm(form);
  if (Object.keys(errors).length > 0) return { errors };
  await startCompany(getDb(), user.id, values);
  redirect("/company");
}

export async function saveCompanyAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const member = await requireMember("edit company");
  const { values, errors } = readCompanyForm(form);
  if (Object.keys(errors).length > 0) return { errors };
  await orNotFound(saveCompany(getDb(), member, values));
  refresh(() => {
    revalidatePath(`/companies/${member.companySlug}`);
    // Every job page names its company, so all of them are made again.
    revalidatePath("/jobs/[slug]", "page");
  });
  revalidatePath("/company", "layout");
  return { errors: {}, message: "Saved. The public pages are up to date." };
}

export async function inviteAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const member = await requireMember("manage team");
  const email = readField(form, "email").trim();
  const role = readRole(readField(form, "role"));
  const errors: FieldErrors = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    errors.email = "Enter an email address, such as name@example.com.";
  if (!role) errors.role = "Choose a role.";
  if (!role || errors.email) return { errors };
  const result = await orNotFound(invite(getDb(), member, email, role));
  if (result === "already in team")
    return { errors: { email: "This person is already in your team." } };
  if (result === "too many")
    return {
      errors: {
        email:
          "Too many invitations were sent. For a new address, try again tomorrow. For the same one, wait an hour.",
      },
    };
  wakeWorker();
  revalidatePath("/company/team");
  return {
    errors: {},
    message: `An invitation is on its way to ${email}. It works once, for 7 days, and only for that address.`,
  };
}

export async function cancelInvitationAction(id: string) {
  const member = await requireMember("manage team");
  await cancelInvitation(getDb(), member, String(id));
  revalidatePath("/company/team");
}

export async function changeMemberAction(
  userId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const member = await requireMember("manage team");
  const remove = readField(form, "remove") === "yes";
  const role = remove ? null : readRole(readField(form, "role"));
  if (!remove && !role) return { errors: { role: "Choose a role." } };
  const result = await orNotFound(
    changeMember(getDb(), member, String(userId), role),
  );
  if (result === "last owner")
    return {
      errors: {},
      message: "A company needs at least one owner. Choose another one first.",
    };
  revalidatePath("/company", "layout");
  return { errors: {}, message: "Saved." };
}

export async function joinAction(token: string): Promise<void> {
  const user = await currentUser();
  const address = `/invite/${encodeURIComponent(token)}`;
  if (!user) redirect(address);
  const result = await acceptInvitation(getDb(), user, String(token));
  // The invitation page explains what went wrong.
  redirect(result === "joined" ? "/company" : address);
}
