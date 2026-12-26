/** Shared with the browser, so this file must import nothing private. */
import type { ReportReason } from "@/db/schema";

export const reasonLabel: Record<ReportReason, string> = {
  scam: "It looks like a scam",
  asks_for_money: "It asks for money, bank details or identity documents",
  wrong_facts: "The pay, place, hours or closing date is wrong",
  unfair: "It treats some people unfairly",
  closed: "The job is no longer open",
  other: "Something else",
};

export const reasonOptions = Object.entries(reasonLabel).map(
  ([value, label]) => ({ value, label }),
);

export const readReason = (text: string): ReportReason | null =>
  Object.hasOwn(reasonLabel, text) ? (text as ReportReason) : null;

export const LONGEST_REPORT = 1000;
