"use client";

import { useRef, useState, type FormEvent } from "react";
import { TextField } from "./form";

/** Sends a request to the sign-in library. Returns a problem, or null. */
async function send(path: string, body: object): Promise<string | null> {
  try {
    const answer = await fetch(`/api/auth/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (answer.ok) return null;
    if (answer.status === 429)
      return "Too many tries. Wait a minute, then try again.";
    const { message } = await answer.json();
    return message ?? "That did not work. Please try again.";
  } catch {
    return "The site could not be reached. Please try again.";
  }
}

/** Signs in, or makes an account first when `register` is set. */
export function AccountForm({
  register = false,
  email,
  next,
}: {
  register?: boolean;
  /** Fixed when the person was invited. */
  email?: string;
  next: string;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const result = useRef<HTMLParagraphElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const found = await send(
      register ? "sign-up/email" : "sign-in/email",
      values,
    );
    // A full page load, so nothing from before signing in is kept.
    if (!found) return location.assign(next);
    setProblem(found);
    setBusy(false);
    result.current?.focus();
  }

  return (
    // "post" keeps a password out of the address if scripts have not loaded.
    <form method="post" onSubmit={submit} className="short-form">
      <p
        ref={result}
        tabIndex={-1}
        role="alert"
        className={problem ? "problem" : undefined}
      >
        {problem}
      </p>
      {register && (
        <TextField name="name" label="Your name" autoComplete="name" />
      )}
      <TextField
        name="email"
        label="Work email"
        type="email"
        autoComplete="username"
        value={email}
        readOnly={email !== undefined}
      />
      <TextField
        name="password"
        label="Password"
        type="password"
        hint={register ? "12 characters or more." : undefined}
        autoComplete={register ? "new-password" : "current-password"}
      />
      <button className="button" disabled={busy}>
        {register ? "Create account" : "Sign in"}
      </button>
    </form>
  );
}

export function SignOut({ next = "/employers" }: { next?: string }) {
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <>
      <button
        className="link-button"
        onClick={async () => {
          const found = await send("sign-out", {});
          if (found) setProblem(found);
          else location.assign(next);
        }}
      >
        Sign out
      </button>
      <span role="alert">{problem}</span>
    </>
  );
}
