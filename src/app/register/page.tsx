import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/company/session";
import { findInvitation } from "@/company/team";
import { AccountForm } from "@/components/account-forms";
import { getDb } from "@/db";

export const metadata: Metadata = { title: "Create an account" };

export default async function RegisterPage({
  searchParams,
}: PageProps<"/register">) {
  const { invite } = await searchParams;
  const token = typeof invite === "string" ? invite : null;
  const next = token ? `/invite/${encodeURIComponent(token)}` : "/company";
  if (await currentUser()) redirect(next);
  const invitation = token && (await findInvitation(getDb(), token));
  return (
    <>
      <h1>Create an account</h1>
      <p>
        {invitation
          ? `Then you can join ${invitation.companyName}.`
          : "Then you can add your company. To join a team that is already here, ask its owner to invite you."}
      </p>
      <AccountForm
        register
        email={invitation ? invitation.email : undefined}
        invite={invitation ? token : undefined}
      />
      <p>
        Already have an account?{" "}
        <Link
          href={
            token ? `/sign-in?invite=${encodeURIComponent(token)}` : "/sign-in"
          }
        >
          Sign in
        </Link>
      </p>
    </>
  );
}
