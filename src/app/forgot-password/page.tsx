import type { Metadata } from "next";
import Link from "next/link";
import { requireOpenArea } from "@/company/session";
import { ForgotForm } from "@/components/account-forms";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ForgotPage() {
  await requireOpenArea();
  return (
    <>
      <h1>Choose a new password</h1>
      <p>We will email you a link.</p>
      <ForgotForm />
      <p>
        <Link href="/sign-in">Back to sign in</Link>
      </p>
    </>
  );
}
