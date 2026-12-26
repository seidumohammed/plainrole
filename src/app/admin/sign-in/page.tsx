import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/admin/session";
import { AdminSignInForm } from "@/components/admin-forms";

export const metadata: Metadata = { title: "Administrator sign-in" };

export default async function AdminSignInPage() {
  if (await currentAdmin()) redirect("/admin");
  return (
    <>
      <h1>Administrator sign-in</h1>
      <p>
        For the people who run Plainrole. Company accounts do not work here.
      </p>
      <AdminSignInForm />
    </>
  );
}
