/** Sends waiting emails. */
import type { Database } from "@/db/client";
import { startWorker as start, wake } from "@/lib/worker";
import {
  claimEmail,
  cleanUp,
  finishEmail,
  nextDue,
  stillTrue,
  tryLater,
} from "./outbox";
import type { Send } from "./send";

const DAY = 86_400_000;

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
  if (!(await stillTrue(db, id))) {
    await finishEmail(db, id, "cancelled", "no longer true");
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

export const startWorker = (db: Database, send: Send) =>
  start("email", {
    doNext: () => sendNext(db, send),
    nextDue: () => nextDue(db),
    cleanUp: () => cleanUp(db),
    cleanEvery: DAY,
  });

export const wakeWorker = () => wake("email");
