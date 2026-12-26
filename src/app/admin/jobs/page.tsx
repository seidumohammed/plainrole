import type { Metadata } from "next";
import Link from "next/link";
import { findJobs } from "@/admin/moderate";
import { requireAdmin } from "@/admin/session";
import { getDb } from "@/db";
import { oneLine } from "@/lib/text";
import { sourceLabel } from "@/sources/names";

export const metadata: Metadata = { title: "Find a job" };

export default async function AdminJobsPage({
  searchParams,
}: PageProps<"/admin/jobs">) {
  await requireAdmin();
  const { q, hidden } = await searchParams;
  const words = typeof q === "string" ? oneLine(q).slice(0, 100) : "";
  const jobs = await findJobs(getDb(), words, hidden === "yes");
  return (
    <>
      <h1>Jobs</h1>
      <form className="admin-search" role="search">
        <label>
          <span>Job title or employer</span>
          <input type="search" name="q" defaultValue={words} maxLength={100} />
        </label>
        <label className="choice">
          <input
            type="checkbox"
            name="hidden"
            value="yes"
            defaultChecked={hidden === "yes"}
          />
          Hidden jobs only
        </label>
        <button className="button">Search</button>
      </form>
      {jobs.length === 0 && <p>No jobs match.</p>}
      <ul className="plain-list people">
        {jobs.map((job) => (
          <li key={job.id}>
            <Link href={`/admin/jobs/${job.id}`}>{job.title}</Link>
            <span className="quiet">
              {job.employer}
              {job.source && `, from ${sourceLabel(job.source)}`}
              {job.hiddenAt ? ". Hidden" : job.running ? "" : ". Closed"}
            </span>
          </li>
        ))}
      </ul>
      {jobs.length === 50 && (
        <p className="quiet">These are the 50 newest. Search to find others.</p>
      )}
    </>
  );
}
