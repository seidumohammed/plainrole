import type { Ask } from "@/sources/outside-job";

const DAY = 86_400;
const now = () => Math.floor(Date.now() / 1000);

/** A made-up job in the form of the real source. */
export const outside = (
  name: string,
  changes: Record<string, unknown> = {},
) => ({
  title: "Product Designer",
  excerpt: "Design a booking app &amp; more",
  companyName: "Tarn &amp; Fell",
  employmentType: "Full Time",
  minSalary: 45.5,
  maxSalary: 60,
  salaryPeriod: "hourly",
  seniority: ["Mid-level"],
  currency: "USD",
  locationRestrictions: [] as string[],
  timezoneRestrictions: [] as number[],
  categories: ["Product-Designer"],
  parentCategories: ["Design"],
  description:
    "<h3>The work:</h3><ul><li>Draw <b>screens</b></li></ul><p>Good pay</p>",
  pubDate: now() - DAY,
  expiryDate: now() + 30 * DAY,
  applicationLink: `https://himalayas.app/companies/tarn/jobs/${name}?utm_source=api`,
  guid: `https://himalayas.app/companies/tarn/jobs/${name}`,
  ...changes,
});
export type Outside = ReturnType<typeof outside>;

/** Stands in for the source, and remembers what it was asked. */
export function pretendSource(pages: {
  worldwide?: Outside[][];
  newest?: Outside[][];
  /** Jobs that are open but on no page. */
  quiet?: Outside[];
}) {
  const asked: string[] = [];
  const ask: Ask = async (address) => {
    const { pathname, searchParams } = new URL(address);
    asked.push(pathname);
    if (pathname === "/jobs/api/search") {
      const page = Number(searchParams.get("page")) - 1;
      return Response.json({ jobs: pages.worldwide?.[page] ?? [] });
    }
    if (pathname === "/jobs/api") {
      const page = Number(searchParams.get("cursor") ?? 0);
      const list = pages.newest ?? [];
      return Response.json({
        jobs: list[page] ?? [],
        nextCursor: page + 1 < list.length ? String(page + 1) : undefined,
      });
    }
    const job = pages.quiet?.find(
      ({ guid }) =>
        new URL(guid).pathname === pathname.replace("/jobs/api", ""),
    );
    return job
      ? Response.json({ job })
      : Response.json({ ok: false }, { status: 410 });
  };
  return { ask, asked, pages };
}
