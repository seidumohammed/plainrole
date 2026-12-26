"use server";

// Anyone can call these with any values, not only our own forms. Each one asks
// who is signed in, and the functions it calls check the role again.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { LONGEST_NOTE, LONGEST_PLACE, readStep } from "@/applications/steps";
import {
  anyPart,
  EMAILED,
  LONGEST_EMAIL,
  unknownPart,
} from "@/applications/templates";
import {
  addNote,
  moveApplicant,
  removeNote,
  stopMoveEmail,
} from "@/company/applicants";
import { cancelTime, setTime } from "@/company/appointments";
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
import { saveTemplate } from "@/company/templates";
import { getDb } from "@/db";
import { discreetly } from "@/db/errors";
import { wakeWorker } from "@/email/worker";
import { readCompanyForm } from "@/lib/company-form";
import { isDay, readJobForm } from "@/lib/job-form";
import { isTimeZone } from "@/lib/places";
import { refresh, refreshPublicPages } from "@/lib/stored-pages";
import { manyLines, oneLine, readField, type FieldErrors } from "@/lib/text";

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
  const email = readField(form, "email") === "yes" && to !== "new";
  const words = email ? manyLines(readField(form, "words")) : null;
  const wrong = words === null ? null : wrongWords(words);
  if (words === "") return { errors: { words: "Write the email first." } };
  const left = words && anyPart(words);
  if (wrong || left)
    return {
      errors: { words: wrong ?? `Fill in ${left} before you send this.` },
    };
  const moved = await discreetly(
    moveApplicant(getDb(), member, String(id), from, to, words),
  );
  if (moved.result === "missing")
    return { errors: {}, message: "This application no longer exists." };
  if (moved.result === "too many") return { errors: {}, message: tooMany };
  wakeWorker();
  redirect(`${applicantPage(jobId, id)}?done=${moved.result}`);
}

const tooMany =
  "Nothing was changed. This person was sent too many emails in the last hour. Try again later, or move them without an email.";

const wrongWords = (words: string) =>
  words.length > LONGEST_EMAIL
    ? `Keep the email to ${LONGEST_EMAIL} characters or fewer.`
    : null;

const timeProblems = {
  missing: "This application no longer exists.",
  changed:
    "Nothing was changed, because a colleague changed the time while you were deciding. Open the page again to see it.",
  "wrong step": "This person is no longer at a step that has a time.",
  "too soon": "Choose a time at least an hour from now.",
  "too far": "Choose a time within a year from now.",
  "too many": tooMany,
};

export async function setTimeAction(
  jobId: string,
  id: string,
  seen: string | null,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const member = await requireMember("move applicants");
  const day = readField(form, "day");
  const time = readField(form, "time");
  const timeZone = readField(form, "timeZone");
  const place = oneLine(readField(form, "place"));
  const errors: FieldErrors = {};
  if (!isDay(day)) errors.day = "Choose a day.";
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) errors.time = "Enter a time.";
  if (!isTimeZone(timeZone)) errors.timeZone = "Choose a time zone.";
  if (!place) errors.place = "Say where, or how.";
  if (place.length > LONGEST_PLACE)
    errors.place = `Keep this to ${LONGEST_PLACE} characters or fewer.`;
  if (Object.keys(errors).length > 0) return { errors };
  const result = await discreetly(
    setTime(getDb(), member, String(id), seen && String(seen), {
      day,
      time,
      timeZone,
      place,
    }),
  );
  if (result === "too soon" || result === "too far")
    return { errors: { day: timeProblems[result] } };
  if (result !== "set") return { errors: {}, message: timeProblems[result] };
  wakeWorker();
  redirect(`${applicantPage(jobId, id)}?done=time`);
}

export async function cancelTimeAction(
  jobId: string,
  id: string,
  seen: string,
) {
  const member = await requireMember("move applicants");
  const result = await discreetly(
    cancelTime(getDb(), member, String(id), String(seen)),
  );
  wakeWorker();
  redirect(`${applicantPage(jobId, id)}?done=${result.replace(" ", "-")}`);
}

export async function stopEmailAction(jobId: string, id: string) {
  const member = await requireMember("move applicants");
  await stopMoveEmail(getDb(), member, String(id));
  redirect(`${applicantPage(jobId, id)}?done=stopped`);
}

export async function saveTemplateAction(
  step: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const member = await requireMember("move applicants");
  const found = EMAILED.find((one) => one === step);
  if (!found) return { errors: {} };
  const usual = readField(form, "usual") === "yes";
  const words = usual ? "" : manyLines(readField(form, step));
  const unknown = unknownPart(words);
  const problem =
    wrongWords(words) ??
    (unknown
      ? `${unknown} is not filled in. Use {name}, {job} or {company}.`
      : null);
  if (problem) return { errors: { [step]: problem } };
  await discreetly(saveTemplate(getDb(), member, found, words));
  revalidatePath("/company/emails");
  redirect(`/company/emails?done=${found}`);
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
