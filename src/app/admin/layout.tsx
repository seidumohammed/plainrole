import Link from "next/link";
import type { ReactNode } from "react";
import { currentAdmin } from "@/admin/session";
import { signOutAction } from "./actions";

// This only draws the menu. Each page checks for itself who is asking.
export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const admin = await currentAdmin();
  if (!admin) return children;
  return (
    <>
      <div className="company-bar">
        <strong>Administration</strong>
        <nav aria-label="Administration">
          <Link href="/admin">Overview</Link>
          <Link href="/admin/companies">Companies</Link>
          <Link href="/admin/reports">Reports</Link>
          <Link href="/admin/jobs">Jobs</Link>
          <Link href="/admin/log">Log</Link>
        </nav>
        <form className="who" action={signOutAction}>
          <span className="quiet">{admin}</span>{" "}
          <button className="link-button">Sign out</button>
        </form>
      </div>
      {children}
    </>
  );
}
