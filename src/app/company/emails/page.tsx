import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MINUTES_BEFORE_SHOWN, stepLabel } from "@/applications/steps";
import { EMAILED } from "@/applications/templates";
import { can } from "@/company/roles";
import { requireMember } from "@/company/session";
import { getTemplates } from "@/company/templates";
import { TemplateForm } from "@/components/template-form";
import { getDb } from "@/db";

export const metadata: Metadata = { title: "Emails to applicants" };

export default async function EmailsPage({
  searchParams,
}: PageProps<"/company/emails">) {
  const member = await requireMember();
  if (!can(member.role, "move applicants")) notFound();
  const templates = await getTemplates(getDb(), member);
  const { done } = await searchParams;
  return (
    <>
      <h1>Emails to applicants</h1>
      <p>
        These words are filled in when you move somebody, and you can change
        them each time. {"{name}"}, {"{job}"} and {"{company}"} are replaced for
        you. Each email goes {MINUTES_BEFORE_SHOWN} minutes after the move.
      </p>
      {EMAILED.map((step) => (
        <section key={step}>
          {done === step && (
            <p className="message" role="status">
              Saved.
            </p>
          )}
          <TemplateForm
            // A new key shows the saved words after a change.
            key={templates[step]}
            step={step}
            label={`${stepLabel[step]} email`}
            words={templates[step]}
          />
        </section>
      ))}
    </>
  );
}
