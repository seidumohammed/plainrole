/** Shared with the browser, so this file must import nothing private. */
import type { AdminAction, Standing } from "@/db/schema";

export const standingLabel: Record<Standing, string> = {
  waiting: "Waiting",
  approved: "Approved",
  blocked: "Blocked",
};

export const readStanding = (text: unknown): Standing | null =>
  typeof text === "string" && Object.hasOwn(standingLabel, text)
    ? (text as Standing)
    : null;

export const actionLabel: Record<AdminAction, string> = {
  signed_in: "signed in",
  approved_company: "approved",
  blocked_company: "blocked",
  hid_job: "hid",
  showed_job: "showed again",
  dismissed_reports: "closed the reports about",
  asked_for_jobs: "asked for new jobs from",
};

export const LONGEST_REASON = 300;

const free =
  /@(gmail|googlemail|yahoo|ymail|outlook|hotmail|live|msn|icloud|me|aol|proton|protonmail|gmx|mail|zoho|yandex)\.[a-z.]+$/i;

/** Anybody can have one, so it says nothing about where a person works. */
export const isFreeEmail = (email: string) => free.test(email);
