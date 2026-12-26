"use server";

// Anyone can call these with any values, not only our own forms. Each one asks
// who is signed in, and the functions it calls check the role again.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { LONGEST_NOTE, readStep } from "@/applications/steps";
import { addNote, moveApplicant, removeNote } from "@/company/applicants";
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
import { discreetly } from "@/db/errors";
import { wakeWorker } from "@/email/worker";
import { readCompanyForm } from "@/lib/company-form";
import { readJobForm } from "@/lib/job-form";
import { refresh, refreshPublicPages } from "@/lib/stored-pages";
import { manyLines, readField, type FieldErrors } from "@/lib/text";

export type FormState = {
  errors: FieldErrors;
  message?: string;
};

const problems = {
  missing: "This job no longer exists.",
  "too many":
    "Your company has published 20 jobs in the last day, which is the limit. This one was not saved. Save it as a draft, and publish it tomorrow.",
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

const applicantPage = (jobId: string, id: string) =>
  `/company/jobs/${encodeURIComponent(jobId)}/applicants/${encodeURIComponent(id)}`;

export async function moveApplicantAction(
  jobId: string,
  id: string,
  seen: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const member = await requireMember("move applicants");
  const from = readStep(seen);
  const to = readStep(readField(form, "step"));
  if (!from || !to) return { errors: { step: "Choose a step." } };
  const moved = await moveApplicant(getDb(), member, String(id), from, to);
  if (moved.result === "missing")
    return { errors: {}, message: "This application no longer exists." };
  redirect(`${applicantPage(jobId, id)}?done=${moved.result}`);
}

export async function addNoteAction(
  jobId: string,
  id: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const member = await requireMember();
  const note = manyLines(readField(form, "note"));
  if (!note) return { errors: { note: "Write a note first." } };
  if (note.length > LONGEST_NOTE)
    return {
      errors: { note: `Keep the note to ${LONGEST_NOTE} characters or fewer.` },
    };
  // A note is about a person, so it must not reach a log if this fails.
  if (!(await discreetly(addNote(getDb(), member, String(id), note))))
    return { errors: {}, message: "You can no longer open this application." };
  redirect(`${applicantPage(jobId, id)}?done=note`);
}

export async function removeNoteAction(
  jobId: string,
  id: string,
  noteId: string,
) {
  const member = await requireMember();
  await removeNote(getDb(), member, String(noteId));
  redirect(`${applicantPage(jobId, id)}?done=removed`);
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
  const standing = await orNotFound(saveCompany(getDb(), member, values));
  refresh(() => {
    revalidatePath(`/companies/${member.companySlug}`);
    // Every job page names its company, so all of them are made again.
    revalidatePath("/jobs/[slug]", "page");
  });
  revalidatePath("/company", "layout");
  return {
    errors: {},
    message:
      standing === "approved"
        ? "Saved. The public pages are up to date."
        : "Saved. We check the company before its jobs are public.",
  };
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
