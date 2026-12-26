/** A made-up job in the form of Teaching Vacancies, and a pretend service. */
const ORIGIN = "https://teaching-vacancies.service.gov.uk";
const day = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString();

export const schoolJob = (name: string, more: object = {}) => ({
  title: "Maths Teacher",
  datePosted: day(-1).slice(0, 10),
  validThrough: day(20),
  description: "<p>Teach &amp; support.</p><ul><li>Plan lessons</li></ul>",
  occupationalCategory: "teacher",
  employmentType: ["FULL_TIME"],
  jobLocation: {
    address: { addressLocality: "Leeds", addressCountry: "GB" },
  },
  url: `${ORIGIN}/jobs/${name}`,
  hiringOrganization: { name: "Fell Primary School" },
  baseSalary: { value: { value: "£34,069 - £46,940" } },
  ...more,
});

export function pretendTeaching(
  jobs: object[],
  byName: Record<string, object> = {},
) {
  const asked: string[] = [];
  const ask = async (address: string) => {
    const path = address.replace(`${ORIGIN}/api/v1/`, "");
    asked.push(path);
    const name = /^jobs\/(.+)\.json$/.exec(path)?.[1];
    if (!name) return Response.json({ data: jobs, meta: { totalPages: 1 } });
    return byName[name]
      ? Response.json(byName[name])
      : new Response("", { status: 404 });
  };
  return { ask, asked };
}
