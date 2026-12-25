"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormState } from "@/app/company/actions";
import {
  LARGEST_FILE,
  LARGEST_MB,
  LONGEST_ANSWER,
} from "@/applications/limits";
import type { Reply } from "@/applications/receive";
import { ActionForm, FileField, LongField, TextField } from "./form";

/** Sends a form with a file. `done` runs when it was accepted. */
const sendTo =
  (address: string, done: (form: FormData) => void) =>
  async (_: FormState, form: FormData): Promise<FormState> => {
    // Checked here too, so nobody uploads a large file only to be refused.
    const file = form.get("cv");
    if (file instanceof File && file.size > LARGEST_FILE)
      return { errors: { cv: `Choose a file of ${LARGEST_MB} MB or less.` } };
    try {
      const answer = await fetch(address, { method: "POST", body: form });
      const reply: Reply = await answer.json();
      if (reply.done) done(form);
      return reply;
    } catch {
      return {
        errors: {},
        message:
          "It was not sent. Check your connection, then press the button again. Your answers are still here.",
      };
    }
  };

const cvHint = `A PDF or a Word file (.docx), up to ${LARGEST_MB} MB.`;

const needsScripts = (
  <noscript>
    <p className="problem">
      This form needs JavaScript. Please switch it on, then load the page again.
    </p>
  </noscript>
);

export function ApplyForm({
  slug,
  company,
  questions,
}: {
  slug: string;
  company: string;
  questions: string[];
}) {
  const [sentTo, setSentTo] = useState<string | null>(null);
  if (sentTo)
    return (
      <div className="message" role="status">
        <p>
          <strong>One more step: check your email.</strong> We wrote to {sentTo}
          . Open the link there and confirm. {company} cannot see your
          application before you do.
        </p>
        <p>
          The link works for 24 hours. Nothing after a few minutes? Look in the
          spam folder, or load this page again and check the address you typed.
        </p>
      </div>
    );
  return (
    <ActionForm
      className="long-form"
      action={sendTo(`/api/apply/${slug}`, (form) => {
        setSentTo(String(form.get("email")));
        scrollTo({ top: 0 });
      })}
    >
      {({ errors }, busy) => {
        const field = (name: string) => ({ name, error: errors[name] });
        return (
          <>
            {needsScripts}
            <TextField
              {...field("name")}
              label="Your name"
              autoComplete="name"
            />
            <TextField
              {...field("email")}
              label="Email"
              hint="We send a link here. Your application counts once you open it and confirm."
              type="email"
              autoComplete="email"
            />
            <TextField
              {...field("phone")}
              label="Phone (optional)"
              type="tel"
              autoComplete="tel"
            />
            <FileField
              {...field("cv")}
              label="Your CV"
              hint={cvHint}
              accept=".pdf,.docx"
            />
            {questions.map((question, n) => (
              <div key={question}>
                <input type="hidden" name="question" value={question} />
                <LongField
                  {...field(`answer${n}`)}
                  label={question}
                  hint={`Up to ${LONGEST_ANSWER.toLocaleString("en-GB")} characters.`}
                  rows={4}
                />
              </div>
            ))}
            <p className="quiet">
              Only the hiring team at {company} can see what you send. Never pay
              for a job, and never put bank details or identity documents here.
            </p>
            <button className="button" disabled={busy}>
              {busy ? "Sending" : "Send application"}
            </button>
          </>
        );
      }}
    </ActionForm>
  );
}

export function NewCvForm({ code }: { code: string }) {
  const router = useRouter();
  return (
    <ActionForm
      className="short-form"
      action={sendTo(`/api/application/${encodeURIComponent(code)}/cv`, () =>
        router.refresh(),
      )}
    >
      {({ errors }, busy) => (
        <>
          {needsScripts}
          <FileField
            name="cv"
            error={errors.cv}
            label="Your CV"
            hint={cvHint}
            accept=".pdf,.docx"
          />
          <button className="button" disabled={busy}>
            {busy ? "Sending" : "Send CV"}
          </button>
        </>
      )}
    </ActionForm>
  );
}
