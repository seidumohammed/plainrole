/** The words of every email. Each is sent as plain text and as a page. */
import { oneLine } from "@/lib/text";

export type Message = { subject: string; text: string; html: string };

type Parts = {
  subject: string;
  lines: string[];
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
  `<p style="margin:0 0 16px">${safe(text)}</p>`;

function write({ subject, lines, button, after = [] }: Parts): Message {
  const end = "Plainrole";
  const text = [
    ...lines,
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
