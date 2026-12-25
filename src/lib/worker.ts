/**
 * Background work, beside the website in the same process. It does not ask the
 * database every few seconds, because that would keep a sleeping database
 * awake all month. Each worker runs when it is woken, when its next task is
 * due, when the server starts, and once an hour in case something was missed.
 */
import { withoutDetails } from "@/db/errors";

const HOUR = 3_600_000;
const AFTER_TROUBLE = 60_000;

export type Work = {
  /** Does one task. False when none is due. */
  doNext: () => Promise<boolean>;
  /** Milliseconds until the next task, or null when none is waiting. */
  nextDue: () => Promise<number | null>;
  /** Runs before the tasks, at most once in each `cleanEvery` milliseconds. */
  cleanUp: () => Promise<void>;
  cleanEvery: number;
};

const store = globalThis as {
  plainroleWorkers?: Map<string, () => void>;
};
const workers = (store.plainroleWorkers ??= new Map());

export function startWorker(name: string, work: Work) {
  if (workers.has(name)) return;
  let running = false;
  let again = false;
  let timer: NodeJS.Timeout | undefined;
  let cleaned = -Infinity;

  async function run() {
    if (running) {
      again = true;
      return;
    }
    running = true;
    clearTimeout(timer);
    let wait = AFTER_TROUBLE;
    try {
      if (Date.now() - cleaned >= work.cleanEvery) {
        await work.cleanUp();
        cleaned = Date.now();
      }
      do {
        again = false;
        while (await work.doNext());
      } while (again);
      wait = Math.min((await work.nextDue()) ?? HOUR, HOUR);
    } catch (error) {
      console.error(
        `The ${name} worker stopped, and will start again:`,
        withoutDetails(error),
      );
    }
    running = false;
    // Woken while this was finishing.
    timer = setTimeout(run, again ? 0 : wait);
    timer.unref();
  }

  workers.set(name, () => void run());
  void run();
}

/** Call this after the change that added a task is saved. */
export const wake = (name: string) => workers.get(name)?.();

/** Waits 30 seconds, then 2, 8 and 32 minutes, then an hour each time. */
export const waitAfter = (attempts: number) =>
  Math.min(30 * 4 ** (attempts - 1), 3600);

/** Longer than one task can take. After this, a crash is assumed. */
export const LEASE_MINUTES = 2;
