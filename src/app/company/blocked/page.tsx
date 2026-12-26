import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { whyBlocked } from "@/admin/moderate";
import { currentMember, currentUser } from "@/company/session";
import { getDb } from "@/db";

export const metadata: Metadata = { title: "Company blocked" };

export default async function BlockedPage() {
  if (!(await currentUser())) redirect("/sign-in");
  const member = await currentMember();
  if (member?.standing !== "blocked") redirect("/company");
  return (
    <>
      <h1>{member.companyName} is blocked</h1>
      <p>
        An administrator of Plainrole has blocked this company. Its jobs are not
        public, and nobody in the team can open applications.
      </p>
      <p className="message">
        The reason: {await whyBlocked(getDb(), member.companyId)}
      </p>
    </>
  );
}
