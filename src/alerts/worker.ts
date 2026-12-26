/** Writes the job alerts when they are due. */
import type { Database } from "@/db/client";
import { wakeWorker } from "@/email/worker";
import { startWorker } from "@/lib/worker";
import { deleteUnconfirmed, nextAlertDue, sendNextAlert } from "./alerts";

export const startAlertWorker = (db: Database) =>
  startWorker("job alerts", {
    doNext: async () => {
      const done = await sendNextAlert(db);
      if (done) wakeWorker();
      return done;
    },
    nextDue: () => nextAlertDue(db),
    cleanUp: () => deleteUnconfirmed(db),
    cleanEvery: 3_600_000,
  });
