/** Shared with the browser, so this file must import nothing private. */
import type { Step } from "@/db/schema";
import { STEPS } from "./steps";

/** Going back to "New" is not news, so it has no email. */
export type EmailedStep = Exclude<Step, "new">;
export const EMAILED = STEPS.filter((step) => step !== "new") as EmailedStep[];

export const LONGEST_EMAIL = 3000;

export const usualWords: Record<EmailedStep, string> = {
  call: `Hello {name},

Thank you for applying for {job}. We would like to talk with you, and will be in touch to agree a time.

{company}`,
  interview: `Hello {name},

Thank you for your application for {job}. We would like to interview you, and will be in touch to agree a time.

{company}`,
  offer: `Hello {name},

We are pleased to say that we would like to offer you the job of {job}. We will contact you with the details.

{company}`,
  hired: `Hello {name},

Welcome to {company}. We look forward to working with you.

{company}`,
  turned_down: `Hello {name},

Thank you for the time you gave to your application for {job}. We have decided not to go further with it.

We wish you well in your search.

{company}`,
};

type Details = { name: string; job: string; company: string };

export const fillIn = (words: string, details: Details) =>
  words.replace(
    /\{(name|job|company)\}/g,
    (_, part: keyof Details) => details[part],
  );

/** The first {word} that nothing fills in, such as a spelling mistake. */
export const unknownPart = (words: string) =>
  words
    .match(/\{[^{}\n]*\}/g)
    ?.find((part) => !["{name}", "{job}", "{company}"].includes(part));

export const anyPart = (words: string) => /\{[a-z]+\}/i.exec(words)?.[0];
