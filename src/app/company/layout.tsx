import Link from "next/link";
import type { ReactNode } from "react";
import { can } from "@/company/roles";
import { currentMember, currentUser } from "@/company/session";
import { SignOut } from "@/components/account-forms";

// This only draws the menu. Each page checks for itself who is asking, because
// a layout is not run again when someone moves between its pages.
export default async function CompanyLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [user, member] = [await currentUser(), await currentMember()];
  if (!user) return children;
  return (
    <>
      <div className="company-bar">
        {member && <strong>{member.companyName}</strong>}
        {member && member.standing !== "blocked" && (
          <nav aria-label="Company">
            <Link href="/company">Jobs</Link>
            {can(member.role, "move applicants") && (
              <Link href="/company/emails">Emails</Link>
            )}
            <Link href="/company/team">Team</Link>
            {can(member.role, "edit company") && (
              <Link href="/company/details">Details</Link>
            )}
          </nav>
        )}
        <span className="who">
          <span className="quiet">{user.name}</span> <SignOut />
        </span>
      </div>
      {children}
    </>
  );
}
