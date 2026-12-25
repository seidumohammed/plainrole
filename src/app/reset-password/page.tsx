import type { Metadata } from "next";
import Link from "next/link";
import { requireOpenArea } from "@/company/session";
import { resetLinkWorks } from "@/company/auth";
import { ResetForm } from "@/components/account-forms";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPage({
  searchParams,
}: PageProps<"/reset-password">) {
  await requireOpenArea();
  const { token } = await searchParams;
  if (typeof token !== "string" || !(await resetLinkWorks(token)))
    return (
      <>
        <h1>This link no longer works</h1>
        <p>
          It may have been used, or be more than 1 hour old.{" "}
          <Link href="/forgot-password">Ask for a new one</Link>.
        </p>
      </>
    );
  return (
    <>
      <h1>Choose a new password</h1>
      <p>Every device will be signed out.</p>
      <ResetForm token={token} />
    </>
  );
}
