import type { Answer } from "@/db/schema";
import { manyLines, oneLine, readField, type FieldErrors } from "@/lib/text";
import { LONGEST_ANSWER } from "./limits";

export type ApplicationValues = {
  name: string;
  email: string;
  phone: string | null;
  answers: Answer[];
};

/** Plain letters only. Nearly every address is, and mail systems agree on it. */
const EMAIL = /^[!-?A-~]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

/** Checks everything except the CV. The questions are the ones shown. */
export function readApplication(form: FormData): {
  values: ApplicationValues;
  errors: FieldErrors;
} {
  const errors: FieldErrors = {};
  const name = oneLine(readField(form, "name"));
  if (!name) errors.name = "Enter your name.";
  else if (name.length > 100)
    errors.name = "Keep your name to 100 characters or fewer.";

  const email = readField(form, "email").trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 254)
    errors.email = "Enter your full email address, such as name@example.com.";

  const phone = oneLine(readField(form, "phone")) || null;
  if (phone && !/^\+?[\d\s().-]{6,25}$/.test(phone))
    errors.phone = "Use numbers, such as +44 20 7946 0000, or leave it empty.";

  const answers = form
    .getAll("question")
    .slice(0, 5)
    .map((question, n) => {
      const answer = manyLines(readField(form, `answer${n}`));
      if (!answer) errors[`answer${n}`] = "Answer this question.";
      else if (answer.length > LONGEST_ANSWER)
        errors[`answer${n}`] =
          `Keep the answer to ${LONGEST_ANSWER} characters or fewer.`;
      return { question: String(question), answer };
    });
  return { values: { name, email, phone, answers }, errors };
}
