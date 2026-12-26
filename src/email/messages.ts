/** The words of every email. Each is sent as plain text and as a page. */
import type { Step } from "@/db/schema";
import type { ListedJob } from "@/db/search";
import { formatDate, formatPay, formatPlace, formatTime } from "@/lib/format";
import { oneLine } from "@/lib/text";

export type Message = {
  subject: string;
  text: string;
  html: string;
  /** Where an answer goes, when a person should read it. */
  replyTo?: string;
  headers?: Record<string, string>;
};

type Parts = {
  subject: string;
  lines: string[];
  items?: { title: string; link: string; facts: string[] }[];
  button?: { label: string; link: string };
  after?: string[];
};

const safe = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (sign) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        sign
      ]!,
  );

const paragraph = (text: string) =>
  `<p style="margin:0 0 16px">${safe(text).replaceAll("\n", "<br>")}</p>`;

function write({
  subject,
  lines,
  items = [],
  button,
  after = [],
}: Parts): Message {
  const end = "Plainrole";
  const text = [
    ...lines,
    ...items.map(({ title, link, facts }) =>
      [title, ...facts, link].join("\n"),
    ),
    ...(button ? [`${button.label}:\n${button.link}`] : []),
    ...after,
    end,
  ].join("\n\n");
  const link = button && safe(button.link);
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${safe(subject)}</title></head>
<body style="margin:0;padding:24px;background:#ffffff;color:#2a1633;font:17px/1.55 Arial,sans-serif">
<div style="max-width:520px;margin:0 auto">
<h1 style="font-size:24px;line-height:1.25;margin:0 0 16px">${safe(subject)}</h1>
${lines.map(paragraph).join("\n")}
${items
  .map(
    ({ title, link, facts }) =>
      `<p style="margin:0 0 20px"><a href="${safe(link)}" style="color:#7a1f5c;font-weight:bold">${safe(title)}</a><br>${facts.map(safe).join("<br>")}</p>`,
  )
  .join("\n")}
${
  button
    ? `<p style="margin:24px 0"><a href="${link}" style="display:inline-block;padding:13px 22px;border-radius:8px;background:#7a1f5c;color:#ffffff;font-weight:bold;text-decoration:none">${safe(button.label)}</a></p>
<p style="margin:0 0 16px;font-size:14px;overflow-wrap:anywhere">If the button does not work, copy this address: ${link}</p>`
    : ""
}
${after.map(paragraph).join("\n")}
${paragraph(end)}
</div>
</body>
</html>`;
  return { subject, text, html };
}

export const confirmMessage = (link: string) =>
  write({
    subject: "Confirm your email address",
    lines: [
      "Somebody created a Plainrole account with this email address. If it was you, confirm it with the password you chose.",
    ],
    button: { label: "Confirm my address", link },
    after: [
      "The link works for 24 hours.",
      "If it was not you, do nothing. The account cannot be used, and it is deleted after 7 days.",
    ],
  });

/** Sent when somebody registers again. The page itself does not say so. */
export const alreadyHereMessage = (link: string) =>
  write({
    subject: "You already have an account",
    lines: [
      "Somebody tried to create a Plainrole account with this email address, but there is one already.",
      "If it was you, sign in with your password. If you have forgotten it, or never confirmed your address, choose a new password.",
    ],
    button: { label: "Choose a new password", link },
    after: ["If it was not you, do nothing. Nothing has changed."],
  });

export const resetMessage = (link: string) =>
  write({
    subject: "Choose a new password",
    lines: [
      "Somebody asked for a new password for the Plainrole account with this email address.",
    ],
    button: { label: "Choose a new password", link },
    after: [
      "The link works once, for 1 hour.",
      "If it was not you, do nothing. Your password stays the same.",
    ],
  });

export const passwordChangedMessage = (link: string) =>
  write({
    subject: "Your password was changed",
    lines: [
      "The password of your Plainrole account has just been changed. Every device was signed out.",
      "If it was you, there is nothing to do.",
    ],
    button: { label: "This was not me", link },
  });

export const invitationMessage = (
  company: string,
  role: string,
  link: string,
) =>
  write({
    subject: `Join ${oneLine(company)} on Plainrole`,
    lines: [
      `${oneLine(company)} has invited you to its hiring team on Plainrole. Your role: ${role}.`,
    ],
    button: { label: "See the invitation", link },
    after: [
      "The link works once, for 7 days, and only for this email address.",
      "If you do not know this company, do nothing.",
    ],
  });

/** Every email to an applicant ends with this, because scams copy job sites. */
const warning =
  "Nobody at Plainrole will ask you for money, bank details or identity documents.";

const forJob = (title: string, company: string) =>
  `${oneLine(title)} at ${oneLine(company)}`;

export const confirmApplicationMessage = (
  title: string,
  company: string,
  link: string,
) =>
  write({
    subject: `Confirm your application: ${oneLine(title)}`,
    lines: [
      `Somebody used this email address to apply for ${forJob(title, company)}. If it was you, confirm it. The company cannot see your application before you do.`,
    ],
    button: { label: "Check and confirm", link },
    after: [
      "The link works for 24 hours.",
      "If it was not you, do nothing. What was sent is deleted after 24 hours.",
      warning,
    ],
  });

/** Sent when somebody applies again. The page itself does not say so. */
export const alreadyAppliedMessage = (
  title: string,
  company: string,
  link: string,
) =>
  write({
    subject: `You have already applied: ${oneLine(title)}`,
    lines: [
      `You applied for ${forJob(title, company)} before, and that application still stands. What was sent this time is not kept.`,
    ],
    button: { label: "See your application", link },
    after: [warning],
  });

export const applicationReceivedMessage = (
  title: string,
  company: string,
  link: string,
) =>
  write({
    subject: `Application sent: ${oneLine(title)}`,
    lines: [
      `You have applied for ${forJob(title, company)}.`,
      "We now check your CV for viruses. We will write to you if there is a problem with it.",
      "Keep this email. Its link is private, and it is the way back to your application.",
    ],
    button: { label: "See your application", link },
    after: [warning],
  });

export const cvRefusedMessage = (
  title: string,
  company: string,
  link: string,
) =>
  write({
    subject: `Please send your CV again: ${oneLine(title)}`,
    lines: [
      `The CV you sent for ${forJob(title, company)} did not pass our virus check, so we deleted it. The company has not seen it.`,
      "Your application still stands, but it needs a CV. Save yours again as a new PDF, or send it from another device.",
    ],
    button: { label: "Send another CV", link },
    after: [warning],
  });

export const companyApprovedMessage = (company: string, link: string) =>
  write({
    subject: `${oneLine(company)} is approved`,
    lines: [
      `We have checked ${oneLine(company)}. Its published jobs are now public on Plainrole.`,
    ],
    button: { label: "See your jobs", link },
  });

export const companyBlockedMessage = (company: string, reason: string) =>
  write({
    subject: `${oneLine(company)} is blocked`,
    lines: [
      `We have blocked ${oneLine(company)} on Plainrole. Its jobs are not public, and its team cannot open applications.`,
      `The reason: ${oneLine(reason)}`,
    ],
  });

/** The words a recruiter sent with a move. The page is always linked. */
export const movedMessage = (
  title: string,
  company: string,
  body: string,
  link: string,
  replyTo: string,
): Message => ({
  // Never says the decision, because phones show a subject on a locked screen.
  ...write({
    subject: `Your application: ${oneLine(title)}`,
    lines: body.split(/\n{2,}/),
    button: { label: "See your application", link },
    after: [
      `${oneLine(company)} wrote this. An answer to this email goes to them.`,
      warning,
    ],
  }),
  replyTo,
});

export type Meeting = {
  step: Step;
  startsAt: Date;
  timeZone: string;
  place: string;
};

const meeting = (step: Step) => (step === "call" ? "call" : "interview");
const when = ({ startsAt, timeZone }: Meeting) =>
  formatTime(startsAt, timeZone);

export const timeSetMessage = (
  title: string,
  company: string,
  at: Meeting,
  again: boolean,
  link: string,
  replyTo: string,
): Message => ({
  ...write({
    subject: again
      ? `New time for your ${meeting(at.step)}: ${oneLine(title)}`
      : `Time for your ${meeting(at.step)}: ${oneLine(title)}`,
    lines: [
      again
        ? `${oneLine(company)} has changed the time or place of your ${meeting(at.step)} about ${forJob(title, company)}. This one counts:`
        : `${oneLine(company)} has set a time for your ${meeting(at.step)} about ${forJob(title, company)}.`,
      `When: ${when(at)}`,
      `Where: ${oneLine(at.place)}`,
      "If this does not suit you, answer this email.",
    ],
    button: { label: "See your application", link },
    after: [warning],
  }),
  replyTo,
});

export const reminderMessage = (
  title: string,
  company: string,
  at: Meeting,
  link: string,
  replyTo: string,
): Message => ({
  ...write({
    subject: `Reminder of your ${meeting(at.step)}: ${oneLine(title)}`,
    lines: [
      `Your ${meeting(at.step)} about ${forJob(title, company)} is soon.`,
      `When: ${when(at)}`,
      `Where: ${oneLine(at.place)}`,
      "If you cannot come, answer this email.",
    ],
    button: { label: "See your application", link },
    after: [warning],
  }),
  replyTo,
});

export const timeOffMessage = (
  title: string,
  company: string,
  at: Meeting,
  link: string,
  replyTo: string,
): Message => ({
  ...write({
    subject: `Cancelled: your ${meeting(at.step)} for ${oneLine(title)}`,
    lines: [
      `${oneLine(company)} has cancelled your ${meeting(at.step)} of ${when(at)}. Please do not go.`,
      "Your private page shows how your application stands.",
    ],
    button: { label: "See your application", link },
    after: [
      `Do you have a question for ${oneLine(company)}? Answer this email.`,
      warning,
    ],
  }),
  replyTo,
});

export const confirmAlertMessage = (search: string, link: string) =>
  write({
    subject: "Confirm your job alert",
    lines: [
      "Somebody asked Plainrole to send new jobs to this email address. If it was you, confirm it.",
      `The search: ${search}`,
    ],
    button: { label: "Check and confirm", link },
    after: [
      "The link works for 24 hours.",
      "If it was not you, do nothing. You will get no jobs from us.",
    ],
  });

export const alertMessage = (
  search: string,
  jobs: ListedJob[],
  total: number,
  links: { site: string; all: string; alert: string; stop: string },
): Message => ({
  ...write({
    subject: `${total === 1 ? "1 new job" : `${total} new jobs`}: ${search}`,
    lines: ["These jobs are new since we last looked for you."],
    items: jobs.map((job) => ({
      title: oneLine(job.title),
      link: `${links.site}/jobs/${job.slug}`,
      facts: [
        oneLine(job.companyName),
        formatPay(job),
        formatPlace(job),
        `Closes ${formatDate(job.closesOn!)}`,
      ],
    })),
    button: { label: "See every job for this search", link: links.all },
    after: [
      ...(total > jobs.length
        ? [`This email shows the newest ${jobs.length} of ${total}.`]
        : []),
      `You asked for this email. Stop it or see your alert here: ${links.alert}`,
    ],
  }),
  // Mail programs show their own "Unsubscribe" button for these.
  headers: {
    "List-Unsubscribe": `<${links.stop}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  },
});
