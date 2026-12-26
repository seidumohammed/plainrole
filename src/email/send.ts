/** Hands one email over: to the mail provider, or to a folder for tests. */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { siteIsLive } from "@/lib/settings";
import type { Message } from "./messages";

export type Result =
  | { done: true }
  | { done: false; again: boolean; problem: string; waitSeconds?: number };

/** `id` is the same on every try, so a repeat can be recognised. */
export type Send = (
  id: string,
  recipient: string,
  message: Message,
) => Promise<Result>;

const SLOWEST = 20_000;

// These say that this email can never be sent. Anything else, such as a wrong
// key or a busy provider, can be put right, so the email waits.
const HOPELESS = [400, 413, 422];

export function resend(
  key: string,
  from: string,
  address = "https://api.resend.com/emails",
): Send {
  return async (id, to, { subject, text, html, replyTo, headers }) => {
    let answer: Response;
    try {
      answer = await fetch(address, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          "Idempotency-Key": id,
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject,
          text,
          html,
          reply_to: replyTo,
          headers,
        }),
        signal: AbortSignal.timeout(SLOWEST),
        redirect: "error",
      });
    } catch {
      return { done: false, again: true, problem: "no answer" };
    }
    // The answer can repeat the address, so only its code is kept.
    const problem = `provider answered ${answer.status}`;
    await answer.body?.cancel();
    if (answer.ok) return { done: true };
    return {
      done: false,
      again: !HOPELESS.includes(answer.status),
      problem,
      waitSeconds: Number(answer.headers.get("retry-after")) || undefined,
    };
  };
}

/** Writes each email to a file, to read during development and tests. */
export function toFolder(folder: string): Send {
  return async (id, to, message) => {
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, `${id}.html`), message.html);
    await writeFile(
      join(folder, `${id}.json`),
      JSON.stringify({ to, ...message }, null, 2),
    );
    return { done: true };
  };
}

/** Throws when email is not set up, so the company area cannot open. */
export function chooseSend(): Send {
  const { RESEND_API_KEY, EMAIL_FROM, MAIL_FOLDER } = process.env;
  if (RESEND_API_KEY && EMAIL_FROM) return resend(RESEND_API_KEY, EMAIL_FROM);
  if (MAIL_FOLDER && !siteIsLive()) return toFolder(MAIL_FOLDER);
  throw new Error("Email is not set up. Set RESEND_API_KEY and EMAIL_FROM");
}
