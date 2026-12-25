import type { Metadata } from "next";
import Link from "next/link";
import { joinAction } from "@/app/company/actions";
import { roleHelp, roleLabel } from "@/company/roles";
import { currentMember, currentUser } from "@/company/session";
import { findInvitation } from "@/company/team";
import { SignOut } from "@/components/account-forms";
import { getDb } from "@/db";

export const metadata: Metadata = { title: "Invitation" };

export default async function InvitePage({
  params,
}: PageProps<"/invite/[token]">) {
  const token = decodeURIComponent((await params).token);
  const user = await currentUser();
  const invitation = await findInvitation(getDb(), token);
  if (!invitation)
    return (
      <>
        <h1>This invitation cannot be used</h1>
        <p>
          It may have been used, cancelled or replaced, or be more than 7 days
          old. Ask the person who sent it for a new link.
        </p>
        <p>
          <Link href="/company">Go to your company</Link>
        </p>
      </>
    );

  const member = await currentMember();
  const query = `?invite=${encodeURIComponent(token)}`;
  return (
    <>
      <h1>Join {invitation.companyName}</h1>
      <p>
        You are invited as <strong>{roleLabel[invitation.role]}</strong>.{" "}
        {roleHelp[invitation.role]}.
      </p>
      {!user ? (
        <p className="buttons">
          <Link className="button" href={`/register${query}`}>
            Create an account
          </Link>
          <Link className="button second" href={`/sign-in${query}`}>
            Sign in
          </Link>
        </p>
      ) : user.email !== invitation.email ? (
        <p className="message">
          This invitation is for {invitation.email}, and you are signed in as{" "}
          {user.email}.{" "}
          <SignOut next={`/invite/${encodeURIComponent(token)}`} />
        </p>
      ) : member ? (
        <p className="message">
          You already belong to {member.companyName}. One account can belong to
          one company.
        </p>
      ) : (
        // A button, because email scanners open links by themselves.
        <form action={joinAction.bind(null, token)}>
          <button className="button">Join {invitation.companyName}</button>
        </form>
      )}
    </>
  );
}
