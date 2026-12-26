/** Shared with the browser, so this file must import nothing private. */
import type { Step } from "@/db/schema";

/** The applicant sees a move after this long, so a slip can be undone. */
export const MINUTES_BEFORE_SHOWN = 30;

export const LONGEST_NOTE = 2000;
export const LONGEST_PLACE = 200;

export const stepLabel: Record<Step, string> = {
  new: "New",
  call: "Call",
  interview: "Interview",
  offer: "Offer",
  hired: "Hired",
  turned_down: "Turned down",
};

export const STEPS = Object.keys(stepLabel) as Step[];

export const readStep = (text: unknown): Step | null =>
  STEPS.find((step) => step === text) ?? null;

/** What the applicant reads on their own page. */
export function stepForApplicant(step: Step, company: string): string {
  const sentences: Record<Step, string> = {
    new: `${company} has not decided anything yet.`,
    call: `${company} wants to talk with you. They will contact you to agree a time.`,
    interview: `${company} wants to interview you. They will contact you to agree a time.`,
    offer: `${company} wants to offer you the job. They will contact you about it.`,
    hired: `${company} has marked you as hired.`,
    turned_down: `${company} has decided not to go further with your application.`,
  };
  return sentences[step];
}
