import type { Metadata } from "next";
import Link from "next/link";
import { requireOpenArea } from "@/company/session";
import { ConfirmForm } from "@/components/account-forms";

export const metadata: Metadata = { title: "Confirm your address" };

/** Only to fill in the form. The link is checked when the form is sent. */
function readEmail(token: string): string | null {
  try {
    const part = Buffer.from(token.split(".")[1]!, "base64url");
    const { email } = JSON.parse(part.toString("utf8"));
    return typeof email === "string" ? email : null;
  } catch {
    return null;
  }
}

// Opening this page changes nothing, because email scanners open links too.
export default async function ConfirmPage({
  searchParams,
}: PageProps<"/confirm">) {
  await requireOpenArea();
  const { token, invite } = await searchParams;
  const email = typeof token === "string" ? readEmail(token) : null;
  if (typeof token !== "string" || !email)
    return (
      <>
        <h1>This link is not complete</h1>
        <p>
          Copy the whole address from the email, or{" "}
          <Link href="/sign-in">sign in</Link> to get a new one.
        </p>
      </>
    );
  return (
    <>
      <h1>Confirm your address</h1>
      <p>Enter your password to finish.</p>
      <ConfirmForm
        token={token}
        email={email}
        invite={typeof invite === "string" ? invite : undefined}
      />
      <p>
        Did not create this account? Close this page. Nothing will happen.
        Forgotten the password?{" "}
        <Link href="/forgot-password">Choose a new one</Link>.
      </p>
    </>
  );
}
