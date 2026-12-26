import { formatMoment } from "@/lib/format";

type Email = {
  status: "waiting" | "sent" | "failed" | "cancelled";
  dueAt: Date;
} | null;

/** What became of the email to an applicant. */
export function EmailLine({ email }: { email: Email }) {
  if (!email) return null;
  const words = {
    waiting: `An email goes to the applicant at ${formatMoment(email.dueAt)}.`,
    sent: "Emailed to the applicant.",
    failed: "The email could not be sent. Write to them yourself.",
    cancelled: "The email was stopped.",
  };
  return <p className="quiet">{words[email.status]}</p>;
}
