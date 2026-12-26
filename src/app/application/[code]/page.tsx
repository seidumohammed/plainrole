import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getApplication } from "@/applications/apply";
import { readLink } from "@/applications/links";
import { stepForApplicant } from "@/applications/steps";
import { NewCvForm } from "@/components/apply-forms";
import { getDb } from "@/db";
import { dayIn, formatDate, formatTime } from "@/lib/format";
import { areaIsOpen } from "@/lib/settings";
import { confirmAction } from "./actions";

export const metadata: Metadata = {
  title: "Your application",
  // The address of this page is private, so no other page may learn it.
  referrer: "no-referrer",
};

// Opening this page changes nothing, because email scanners open links too.
export default async function ApplicationPage({
  params,
  searchParams,
}: PageProps<"/application/[code]">) {
  await connection();
  if (!areaIsOpen()) notFound();
  const code = decodeURIComponent((await params).code);
  const id = readLink(code);
  const found = id && (await getApplication(getDb(), id));
  if (!found)
    return (
      <>
        <h1>This link does not work</h1>
        <p>
          Copy the whole address from the email. If you did not confirm your
          application within 24 hours, it was deleted, and you can{" "}
          <Link href="/jobs">apply again</Link>.
        </p>
      </>
    );

  const job = (
    <Link href={`/jobs/${found.jobSlug}`}>
      {found.jobTitle} at {found.company}
    </Link>
  );
  if (found.companyBlocked)
    return (
      <>
        <h1>Your application</h1>
        <p className="job-company">{job}</p>
        <p className="message">
          We have removed {found.company} from Plainrole. It can no longer open
          your application or your CV here. If somebody there asks you for money
          or documents, do not send anything.
        </p>
      </>
    );

  if (!found.confirmedAt)
    return (await searchParams).again ? (
      <>
        <h1>You have already applied</h1>
        <p>
          You applied for {job} before, and that application still stands. Its
          link is in the email called &ldquo;Application sent&rdquo;.
        </p>
      </>
    ) : (
      <>
        <h1>Confirm your application</h1>
        <p>For {job}.</p>
        <dl className="details">
          <dt>Email</dt>
          <dd>{found.email}</dd>
          <dt>CV</dt>
          <dd>{found.fileName}</dd>
        </dl>
        <form action={confirmAction.bind(null, code)}>
          <button className="button">Confirm and send</button>
        </form>
        <p className="quiet after-button">
          Not you? Close this page. What was sent is deleted after 24 hours.
        </p>
      </>
    );

  return (
    <>
      <h1>Your application</h1>
      <p className="job-company">{job}</p>
      {!found.fileStatus ? (
        <>
          <div className="problem">
            <p>
              <strong>We need your CV again.</strong> The one you sent did not
              pass our virus check, so we deleted it. {found.company} has not
              seen it.
            </p>
          </div>
          <NewCvForm code={code} />
        </>
      ) : (
        <p className="message">
          {found.fileStatus === "clean"
            ? `Sent. ${found.company} has your application.`
            : "Sent. We are checking your CV for viruses, which usually takes a few minutes. There is nothing for you to do."}
        </p>
      )}
      {found.fileStatus && (
        <p className="job-company">
          {stepForApplicant(found.step, found.company)}
        </p>
      )}
      {found.fileStatus && found.time && (
        <p>
          <strong>
            {formatTime(found.time.startsAt, found.time.timeZone)}
          </strong>
          <br />
          {found.time.place}
        </p>
      )}
      <dl className="details">
        <dt>Sent on</dt>
        <dd>{formatDate(dayIn("UTC", found.confirmedAt))}</dd>
        {found.fileName && (
          <>
            <dt>CV</dt>
            <dd>{found.fileName}</dd>
          </>
        )}
      </dl>
      <h2>How {found.company} decides</h2>
      <ol>
        {found.hiringSteps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p className="quiet">
        This page is private. Anyone who has its address can open it, so do not
        share the link or the email it came in.
      </p>
    </>
  );
}
