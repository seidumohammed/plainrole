import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/company/session";
import { findInvitation } from "@/company/team";
import { AccountForm } from "@/components/account-forms";
import { getDb } from "@/db";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: PageProps<"/sign-in">) {
  const { invite } = await searchParams;
  const token = typeof invite === "string" ? invite : null;
  const next = token ? `/invite/${encodeURIComponent(token)}` : "/company";
  if (await currentUser()) redirect(next);
  const invitation = token && (await findInvitation(getDb(), token));
  return (
    <>
      <h1>Sign in</h1>
      <p>
        For company teams. Looking for work? <Link href="/jobs">See jobs</Link>.
        No account is needed.
      </p>
      <AccountForm
        next={next}
        email={invitation ? invitation.email : undefined}
      />
      <p>
        New here?{" "}
        <Link
          href={
            token
              ? `/register?invite=${encodeURIComponent(token)}`
              : "/register"
          }
        >
          Create an account
        </Link>
      </p>
    </>
  );
}
