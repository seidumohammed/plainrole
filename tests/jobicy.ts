import type { Ask } from "@/sources/outside-job";

const day = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString();

/** A made-up job in the form of the real source. */
export const jobicyJob = (
  id: number,
  changes: Record<string, unknown> = {},
) => ({
  id,
  url: `https://jobicy.com/jobs/${id}-nurse`,
  jobTitle: "Nurse",
  companyName: "Fell Care",
  jobExcerpt: "Care for people",
  jobDescription: "<p>Care for people at home</p>",
  jobIndustry: ["Healthcare &amp; Medical"],
  jobTypeSlugs: ["full-time"],
  jobLevelSlugs: ["senior"],
  jobGeo: "UK,  Ireland",
  salaryMin: 40_000,
  salaryMax: 50_000,
  salaryCurrency: "GBP",
  salaryPeriod: "yearly",
  pubDate: day(-1),
  expiryDate: day(20),
  ...changes,
});

/** Stands in for the source. A job on no page has a state of its own. */
export function pretendJobicy(
  pages: ReturnType<typeof jobicyJob>[][],
  states: Record<number, string> = {},
) {
  const asked: string[] = [];
  const ask: Ask = async (address) => {
    const { pathname, searchParams } = new URL(address);
    asked.push(pathname);
    if (pathname === "/api/jobs/status")
      return Response.json({
        jobs: searchParams
          .get("ids")!
          .split(",")
          .map((id) => ({
            id: Number(id),
            status: states[Number(id)] ?? "unknown",
          })),
      });
    const page = Number(searchParams.get("cursor") ?? 0);
    return Response.json({
      jobs: pages[page] ?? [],
      nextCursor: page + 1 < pages.length ? String(page + 1) : null,
    });
  };
  return { ask, asked };
}
