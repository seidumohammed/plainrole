import Link from "next/link";
import type { listEvents } from "@/admin/moderate";
import { actionLabel } from "@/admin/words";
import { formatMoment } from "@/lib/format";

export function AdminLog({
  events,
}: {
  events: Awaited<ReturnType<typeof listEvents>>;
}) {
  if (events.length === 0) return <p>Nothing yet.</p>;
  return (
    <ol className="plain-list history">
      {events.map(({ id, admin, action, subject, reason, ...event }) => {
        const page = event.jobId
          ? `/admin/jobs/${event.jobId}`
          : event.companyId && `/admin/companies/${event.companyId}`;
        return (
          <li key={id}>
            <p className="quiet">
              <strong>{admin}</strong> {actionLabel[action]}{" "}
              {page ? <Link href={page}>{subject}</Link> : subject}
              {subject && ", "}
              {formatMoment(event.createdAt)}
            </p>
            {reason && <p className="note">{reason}</p>}
          </li>
        );
      })}
    </ol>
  );
}
