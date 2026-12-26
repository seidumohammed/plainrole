import type { Metadata } from "next";
import Link from "next/link";
import { overview } from "@/admin/moderate";
import { requireAdmin } from "@/admin/session";
import { getDb } from "@/db";
import { formatMoment } from "@/lib/format";
import { sourceLabel } from "@/sources/names";
import { refreshNowAction } from "./actions";

export const metadata: Metadata = { title: "Administration" };

const done: Record<string, string> = {
  started: "Started. A full round takes a few minutes.",
  early:
    "Not started. A round is running, or ended less than an hour ago. The platforms ask us not to come more often.",
};

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  await requireAdmin();
  const { open, waiting, reported, sources } = await overview(getDb());
  const message = done[String((await searchParams).done)];
  return (
    <>
      <h1>Overview</h1>
      {message && (
        <p className="message" role="status">
          {message}
        </p>
      )}
      <dl className="details across numbers">
        <div>
          <dt>Companies to check</dt>
          <dd>
            <Link href="/admin/companies">{waiting}</Link>
          </dd>
        </div>
        <div>
          <dt>Jobs with reports</dt>
          <dd>
            <Link href="/admin/reports">{reported}</Link>
          </dd>
        </div>
        <div>
          <dt>Open jobs from companies here</dt>
          <dd>{open.own}</dd>
        </div>
        <div>
          <dt>Open jobs from other platforms</dt>
          <dd>{open.total - open.own}</dd>
        </div>
      </dl>
      <h2>Jobs from other platforms</h2>
      <p>
        Each platform is read about once a day while the site is awake. Closed
        jobs are removed.
      </p>
      {sources.length === 0 && <p>No platform has been read yet.</p>}
      {sources.map((source) => (
        <section key={source.name} aria-labelledby={source.name}>
          <div className="title-row source-title">
            <h3 id={source.name}>{sourceLabel(source.name)}</h3>
            <form action={refreshNowAction.bind(null, source.name)}>
              <button className="button second">
                Read now<span className="sr-only">: {source.name}</span>
              </button>
            </form>
          </div>
          {source.late && (
            <p className="problem">
              {source.finishedAt
                ? `Late. The last full round ended ${formatMoment(source.finishedAt)}.`
                : "No full round has ended yet."}
            </p>
          )}
          <p>{source.open} open jobs.</p>
          {source.rounds.length > 0 && (
            <div
              className="table-box"
              tabIndex={0}
              role="group"
              aria-label={`Rounds of ${sourceLabel(source.name)}`}
            >
              <table>
                <thead>
                  <tr>
                    <th scope="col">Started</th>
                    <th scope="col">New</th>
                    <th scope="col">Removed</th>
                    <th scope="col">Total</th>
                    <th scope="col">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {source.rounds.map((round) => (
                    <tr key={round.id}>
                      <td>{formatMoment(round.startedAt)}</td>
                      <td>{round.finishedAt ? round.added : ""}</td>
                      <td>{round.finishedAt ? round.removed : ""}</td>
                      <td>{round.total}</td>
                      <td>
                        {round.problem ??
                          (round.finishedAt
                            ? "Finished"
                            : "Running, or cut off")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
    </>
  );
}
