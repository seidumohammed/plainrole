/**
 * Sends waiting emails, beside the website in the same process. It does not
 * ask the database every few seconds, because that would keep a sleeping
 * database awake all month. It runs when an email is added, when the next try
 * is due, when the server starts, and once an hour in case something was missed.
 */
import type { Database } from "@/db/client";
import { claimEmail, cleanUp, finishEmail, nextDue, tryLater } from "./outbox";
import type { Send } from "./send";

const HOUR = 3_600_000;
const AFTER_TROUBLE = 60_000;

/** Tries one email. False when none is due. */
export async function sendNext(db: Database, send: Send): Promise<boolean> {
  const email = await claimEmail(db);
  if (!email) return false;
  const { id, message } = email;
  if (!message || email.tooLate) {
    const why = message ? "too late to send" : "locked with another secret";
    console.error(`Email ${id} was given up: ${why}`);
    await finishEmail(db, id, "failed", why);
    return true;
  }
  const result = await send(id, email.recipient, message);
  if (result.done) {
    await finishEmail(db, id, "sent");
  } else {
    console.error(`Email ${id}, try ${email.attempts}: ${result.problem}`);
    if (result.again)
      await tryLater(db, email, result.problem, result.waitSeconds);
    else await finishEmail(db, id, "failed", result.problem);
  }
  return true;
}

type Worker = { wake: () => void };

const store = globalThis as { plainroleMail?: Worker };

export function startWorker(db: Database, send: Send) {
  if (store.plainroleMail) return;
  let running = false;
  let again = false;
  let timer: NodeJS.Timeout | undefined;
  let cleaned = 0;

  async function run() {
    if (running) {
      again = true;
      return;
    }
    running = true;
    clearTimeout(timer);
    let wait = AFTER_TROUBLE;
    try {
      do {
        again = false;
        while (await sendNext(db, send));
      } while (again);
      if (Date.now() - cleaned > 24 * HOUR) {
        await cleanUp(db);
        cleaned = Date.now();
      }
      wait = Math.min((await nextDue(db)) ?? HOUR, HOUR);
    } catch (error) {
      console.error("Sending email stopped, and will start again:", error);
    }
    running = false;
    // Added while this was finishing.
    timer = setTimeout(run, again ? 0 : wait);
    timer.unref();
  }

  store.plainroleMail = { wake: () => void run() };
  void run();
}

/** Call this after the change that added an email is saved. */
export const wakeWorker = () => store.plainroleMail?.wake();
