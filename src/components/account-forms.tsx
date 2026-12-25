"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { TextField } from "./form";

/** Clearer words than the library has. */
const words: Record<string, string> = {
  VALIDATION_ERROR: "Fill in every answer. Write your full email address.",
  INVALID_EMAIL: "Write your full email address, such as name@example.com.",
  PASSWORD_TOO_SHORT: "Choose a password of 12 characters or more.",
  PASSWORD_TOO_LONG: "Choose a password of 128 characters or fewer.",
  INVALID_EMAIL_OR_PASSWORD: "The email address or password is not right.",
};

type Problem = { message: string; code?: string };

/** Asks the sign-in library for something. Returns a problem, or null. */
async function send(path: string, body?: object): Promise<Problem | null> {
  try {
    const answer = await fetch(`/api/auth/${path}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    });
    if (answer.ok) return null;
    if (answer.status === 429)
      return { message: "Too many tries. Wait a minute, then try again." };
    const { message, code } = await answer.json();
    return { message: words[code] ?? message ?? "Please try again.", code };
  } catch {
    return { message: "The site could not be reached. Please try again." };
  }
}

const unconfirmed = (problem: Problem | null) =>
  problem?.code === "EMAIL_NOT_VERIFIED";

/** `work` returns what went wrong. Null means it is dealing with success. */
function SmallForm({
  work,
  button,
  children,
}: {
  work: (values: Record<string, string>) => Promise<ReactNode | null>;
  button: string;
  children: ReactNode;
}) {
  const [problem, setProblem] = useState<ReactNode>(null);
  const [busy, setBusy] = useState(false);
  const result = useRef<HTMLDivElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const values = Object.fromEntries(
      [...form].map(([name, value]) => [name, String(value)]),
    );
    const found = await work(values);
    if (!found) return;
    setProblem(found);
    setBusy(false);
    result.current?.focus();
  }

  return (
    // "post" keeps a password out of the address if scripts have not loaded.
    <form method="post" onSubmit={submit} className="short-form">
      <div
        ref={result}
        tabIndex={-1}
        role="alert"
        className={problem ? "problem" : undefined}
      >
        {problem}
      </div>
      {children}
      <button className="button" disabled={busy}>
        {button}
      </button>
    </form>
  );
}

function SendAgain({ email, next }: { email: string; next: string }) {
  const [answer, setAnswer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button
        type="button"
        className="link-button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const problem = await send("send-verification-email", {
            email,
            callbackURL: next,
          });
          setAnswer(problem?.message ?? "Sent again. Use the newest email.");
          setBusy(false);
        }}
      >
        Send the email again
      </button>{" "}
      <span role="status">{answer}</span>
    </>
  );
}

/** Says the same whether or not the address was already known. */
function CheckEmail({ email, next }: { email: string; next: string }) {
  return (
    <div className="message" role="status">
      <p>
        <strong>Check your email.</strong> We wrote to {email}. Open the link
        there to continue.
      </p>
      <p>
        Nothing after a few minutes? Look in the spam folder.{" "}
        <SendAgain email={email} next={next} />
      </p>
    </div>
  );
}

/** Signs in, or makes an account first when `register` is set. */
export function AccountForm({
  register = false,
  email,
  invite,
}: {
  register?: boolean;
  /** Both are set when the person was invited. */
  email?: string;
  invite?: string;
}) {
  const [written, setWritten] = useState<string | null>(null);
  const next = invite ? `/invite/${encodeURIComponent(invite)}` : "/company";

  async function work(values: Record<string, string>) {
    if (register) {
      const problem = await send("sign-up/email", {
        ...values,
        invite,
        callbackURL: next,
      });
      if (problem) return problem.message;
      // An invited person has shown that the address is theirs.
      if (!invite || (await send("sign-in/email", values))) {
        setWritten(values.email!);
        return null;
      }
    } else {
      const problem = await send("sign-in/email", values);
      if (unconfirmed(problem))
        return (
          <>
            Confirm your address first. We sent you an email with a link.{" "}
            <SendAgain email={values.email!} next={next} />
          </>
        );
      if (problem) return problem.message;
    }
    // A full page load, so nothing from before signing in is kept.
    location.assign(next);
    return null;
  }

  if (written) return <CheckEmail email={written} next={next} />;
  return (
    <SmallForm work={work} button={register ? "Create account" : "Sign in"}>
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
      {!register && (
        <p>
          <Link href="/forgot-password">Forgotten your password?</Link>
        </p>
      )}
    </SmallForm>
  );
}

/**
 * Asks for the password as well as the link. Otherwise a stranger could
 * register your address with a password they know, and wait for you to confirm
 * it for them.
 */
export function ConfirmForm({
  token,
  email,
  invite,
}: {
  token: string;
  email: string;
  invite?: string;
}) {
  const next = invite ? `/invite/${encodeURIComponent(invite)}` : "/company";

  async function work({ password }: Record<string, string>) {
    const signIn = () => send("sign-in/email", { email, password });
    let problem = await signIn();
    if (unconfirmed(problem)) {
      if (await send(`verify-email?token=${encodeURIComponent(token)}`))
        return (
          <>
            This link no longer works. <SendAgain email={email} next={next} />
          </>
        );
      problem = await signIn();
    }
    if (problem) return problem.message;
    location.assign(next);
    return null;
  }

  return (
    <SmallForm work={work} button="Confirm and sign in">
      <TextField
        name="email"
        label="Work email"
        type="email"
        autoComplete="username"
        value={email}
        readOnly
      />
      <TextField
        name="password"
        label="Password"
        type="password"
        hint="The one you chose for this account."
        autoComplete="current-password"
      />
    </SmallForm>
  );
}

export function ForgotForm() {
  const [email, setEmail] = useState<string | null>(null);
  if (email)
    return (
      <div className="message" role="status">
        <p>
          <strong>Check your email.</strong> If {email} has an account, a link
          is on its way. It works for 1 hour.
        </p>
      </div>
    );
  return (
    <SmallForm
      button="Send the link"
      work={async (values) => {
        const problem = await send("request-password-reset", values);
        if (!problem) setEmail(values.email!);
        return problem && problem.message;
      }}
    >
      <TextField
        name="email"
        label="Work email"
        type="email"
        autoComplete="username"
      />
    </SmallForm>
  );
}

export function ResetForm({ token }: { token: string }) {
  const router = useRouter();
  return (
    <SmallForm
      button="Save password"
      work={async ({ password }) => {
        const problem = await send("reset-password", {
          newPassword: password,
          token,
        });
        if (problem?.code === "INVALID_TOKEN")
          return (
            <>
              This link no longer works.{" "}
              <Link href="/forgot-password">Ask for a new one</Link>.
            </>
          );
        if (problem) return problem.message;
        router.push("/sign-in?done=password");
        return null;
      }}
    >
      <TextField
        name="password"
        label="New password"
        type="password"
        hint="12 characters or more."
        autoComplete="new-password"
      />
    </SmallForm>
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
          if (found) setProblem(found.message);
          else location.assign(next);
        }}
      >
        Sign out
      </button>
      <span role="alert">{problem}</span>
    </>
  );
}
