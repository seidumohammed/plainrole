import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { filtersOf, getAlert, MOST_ALERTS } from "@/alerts/alerts";
import { readAlertLink } from "@/alerts/links";
import { getDb } from "@/db";
import { searchName } from "@/lib/describe";
import { jobsAddress } from "@/lib/filters";
import { alertsAreOpen } from "@/lib/settings";
import { confirmAlertAction, stopAlertAction } from "../actions";

export const metadata: Metadata = {
  title: "Your job alert",
  // The address of this page is private, so no other page may learn it.
  referrer: "no-referrer",
};

// Opening this page changes nothing, because email scanners open links too.
export default async function AlertPage({
  params,
  searchParams,
}: PageProps<"/alerts/[code]">) {
  await connection();
  const code = decodeURIComponent((await params).code);
  const id = readAlertLink(code);
  if (!id) notFound();
  const { done } = await searchParams;
  const alert = await getAlert(getDb(), id);
  if (!alert)
    return (
      <>
        <h1>
          {done === "stopped" ? "Alert stopped" : "There is no alert here"}
        </h1>
        <p role="status">
          {done === "stopped"
            ? "We will send nothing more for it, and we deleted the address."
            : "It was stopped, or it was not confirmed within 24 hours."}
        </p>
        <p>
          <Link href="/jobs">See all jobs</Link>
        </p>
      </>
    );

  const filters = filtersOf(alert.query);
  const often = alert.everyDays === 1 ? "once a day" : "once a week";
  const stop = (label: string) => (
    <form action={stopAlertAction.bind(null, code)}>
      <button className="button secondary">{label}</button>
    </form>
  );
  return (
    <>
      <h1>{alert.confirmedAt ? "Your job alert" : "Confirm your job alert"}</h1>
      {done === "full" && (
        <p className="problem" role="alert">
          This address already has {MOST_ALERTS} alerts. Stop one of them first.
        </p>
      )}
      <dl className="details">
        <dt>Search</dt>
        <dd>
          <Link href={jobsAddress(filters)}>{searchName(filters)}</Link>
        </dd>
        <dt>Email</dt>
        <dd>{alert.email}</dd>
        <dt>Sent</dt>
        <dd>{often}, when there are new jobs</dd>
      </dl>
      {alert.confirmedAt ? (
        <>
          {done === "yes" && (
            <p className="message" role="status">
              Confirmed. The first email comes when there are new jobs.
            </p>
          )}
          {stop("Stop this alert")}
        </>
      ) : alertsAreOpen() ? (
        <form action={confirmAlertAction.bind(null, code)}>
          <button className="button">Confirm the alert</button>
        </form>
      ) : (
        <p>Job alerts are closed at the moment.</p>
      )}
    </>
  );
}
