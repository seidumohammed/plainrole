import type { ListedJob } from "@/db/search";
import { formatDate, formatPay, formatPlace, hoursLabel } from "@/lib/format";

type Facts = Pick<
  ListedJob,
  | "payMin"
  | "payMax"
  | "currency"
  | "payPeriod"
  | "workplace"
  | "city"
  | "country"
  | "remoteCountries"
  | "hours"
  | "closesOn"
>;

/** Pay, place, hours and closing date. Always these four, in this order. */
export function FactLine({ job, soon }: { job: Facts; soon?: string | null }) {
  return (
    <dl className="facts">
      <div>
        <dt>Pay</dt>
        <dd>{formatPay(job)}</dd>
      </div>
      <div>
        <dt>Place</dt>
        <dd>{formatPlace(job)}</dd>
      </div>
      <div>
        <dt>Hours</dt>
        <dd>{job.hours ? hoursLabel[job.hours] : "Not given"}</dd>
      </div>
      <div>
        <dt>Closes</dt>
        <dd>
          {job.closesOn ? formatDate(job.closesOn) : "Not given"}
          {soon && <span className="soon">{soon}</span>}
        </dd>
      </div>
    </dl>
  );
}
