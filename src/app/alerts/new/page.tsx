import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { alertSearch } from "@/alerts/alerts";
import { AlertForm } from "@/components/alert-form";
import { searchName } from "@/lib/describe";
import { jobsAddress, readFilters, usedParts } from "@/lib/filters";
import { alertsAreOpen } from "@/lib/settings";

export const metadata: Metadata = { title: "Job alert" };

export default async function NewAlertPage({
  searchParams,
}: PageProps<"/alerts/new">) {
  const values = await searchParams;
  if (!alertsAreOpen()) notFound();
  if (values.sent === "yes")
    return (
      <>
        <h1>Check your email</h1>
        <p role="status">
          We sent a link to that address. Your alert starts when you confirm it
          there. The link works for 24 hours.
        </p>
        <p>
          <Link href="/jobs">See all jobs</Link>
        </p>
      </>
    );
  const filters = alertSearch(readFilters(values));
  if (usedParts(filters).length === 0) redirect("/jobs");
  const address = jobsAddress(filters);
  return (
    <>
      <h1>Email me new jobs</h1>
      <p className="job-company">
        For this search: <Link href={address}>{searchName(filters)}</Link>
      </p>
      <AlertForm search={address.split("?")[1]!} />
      <p className="quiet after-button">
        We use your address for this alert only. Stopping the alert deletes it.
      </p>
    </>
  );
}
