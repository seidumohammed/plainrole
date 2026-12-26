/**
 * Real jobs in schools and colleges in England, nearly all on site, from the
 * service of the Department for Education. Anybody may reuse them under the
 * Open Government Licence, but nobody may charge for hiring through them.
 * https://teaching-vacancies.service.gov.uk/pages/terms-and-conditions
 *
 * It holds thousands of jobs, newest first. We read the newest pages, and ask
 * for an older job by its name.
 */
import {
  makeJob,
  reader,
  usualAsk,
  type Ask,
  type Source,
} from "./outside-job";
import { plainLine, plainText } from "./plain-text";

const ORIGIN = "https://teaching-vacancies.service.gov.uk";
const PAGES = 15;

/** What the service calls teaching. For other work the title says more. */
const teaching = new Set([
  "teacher",
  "headteacher",
  "deputy_headteacher",
  "assistant_headteacher",
  "head_of_year_or_phase",
  "head_of_department_or_curriculum",
  "teaching_assistant",
  "higher_level_teaching_assistant",
  "education_support",
  "sendco",
]);

const hints: Record<string, string> = {
  administration_hr_data_and_finance: "administration",
  it_support: "it support",
};

const AMOUNT = "£\\s?(\\d{1,3}(?:,?\\d{3})*(?:\\.\\d{1,2})?)(?![\\d.,]*\\d)";
const fromMenu = new RegExp(
  `^${AMOUNT}(?: [-–] ${AMOUNT})? (Annually|Hourly)(?: \\((Actual|FTE)\\))?$`,
);
const everyAmount = new RegExp(AMOUNT, "g");
const range = new RegExp(`${AMOUNT} ?(?:-|–|to) ?${AMOUNT}`);
/** With one of these words, the amount is not simply what somebody gets. */
const unclear =
  /up to|from|starting|circa|\bc\.|approx|minimum|negotia|pro.?rat|term.?time|plus|day|week|month|depend|subject|\+/i;

type Pay = { low: number; high: number; period: "hour" | "year" };

/**
 * Schools write pay in their own words. Only a clear amount is taken. A yearly
 * amount for full-time work is refused on a part-time job, because the person
 * who gets the job would be paid less than it says.
 */
export function readPay(words: string, fullTime: boolean): Pay | null {
  const pay = (
    low: string,
    high: string | undefined,
    period: Pay["period"],
  ) => {
    const number = (text: string) => Number(text.replaceAll(",", ""));
    return { low: number(low), high: number(high ?? low), period };
  };
  const lines = words
    .split(/[\r\n]+/)
    .map(plainLine)
    .filter(Boolean);
  // The first line often comes from a menu, and then says exactly what it is.
  const menu = fromMenu.exec(lines[0] ?? "");
  if (menu) {
    const rest = lines.slice(1).join(" ");
    if (menu[4] === "FTE" && (!fullTime || /actual|pro.?rat/i.test(rest)))
      return null;
    return pay(menu[1]!, menu[2], menu[3] === "Hourly" ? "hour" : "year");
  }

  const text = lines.join(" ");
  const actual = /\bactual\b/i.test(text);
  const hour = /hour/i.test(text);
  const year = /annu|\bp\.?a\b|year/i.test(text);
  if (unclear.test(text) || (hour && year)) return null;
  if (!fullTime && !actual && !hour) return null;
  if (/\bfte\b|equivalent/i.test(text) && (!fullTime || actual)) return null;
  const amounts = [...text.matchAll(everyAmount)].map((found) => found[1]!);
  if (amounts.length === 0 || amounts.length > 2) return null;
  if (amounts.length === 2 && !range.test(text)) return null;
  return pay(amounts[0]!, amounts[1], hour ? "hour" : "year");
}

export const readTeachingVacancy: Source["read"] = (from, now) => {
  const { raw, text, list } = reader(from);
  const address = reader(reader(raw.jobLocation).raw.address);
  const school = reader(raw.hiringOrganization);
  const words = reader(reader(raw.baseSalary).raw.value).text("value");
  const types = list("employmentType");
  const fullTime = types.includes("FULL_TIME");
  // Some jobs can be done either way. We have no honest way to show one fact.
  if (fullTime === types.includes("PART_TIME")) return null;
  const city = address.text("addressLocality").trim();
  if (!city || address.text("addressCountry") !== "GB") return null;
  const pay = readPay(words, fullTime);
  if (!pay) return null;
  const about = plainText(text("description"));
  const start = about.split("\n").find((line) => !line.startsWith("## ")) ?? "";
  const work = text("occupationalCategory");
  return makeJob(
    {
      source: "teaching-vacancies",
      sourceId: text("url").split("/").at(-1) ?? "",
      link: text("url"),
      origin: ORIGIN,
      title: text("title"),
      employer: school.text("name"),
      excerpt: start.length > 300 ? `${start.slice(0, 299)}…` : start,
      description: `${text("description")}<h2>Pay, in the words of the employer</h2><p>${words.replaceAll("<", "&lt;")}</p>`,
      categories: [hints[work] ?? ""],
      kind: teaching.has(work) ? "teaching" : undefined,
      payMin: pay.low,
      payMax: pay.high,
      currency: "GBP",
      payPeriod: pay.period,
      level: null,
      hours: fullTime ? "full_time" : "part_time",
      contract: types.includes("TEMPORARY") ? "temporary" : undefined,
      place: { city, country: "GB" },
      published: new Date(text("datePosted")),
      expires: new Date(text("validThrough")),
    },
    now,
  );
};

/** `ask` and `pause` are changed only by tests. */
export function teachingVacancies(ask: Ask = usualAsk, pause = 500): Source {
  const read = async (path: string) => {
    await new Promise((done) => setTimeout(done, pause));
    const response = await ask(`${ORIGIN}/api/v1/${path}`);
    if (response.status === 404) return null;
    if (!response.ok)
      throw new Error(`Teaching Vacancies answered ${response.status}`);
    return (await response.json()) as Record<string, unknown>;
  };
  return {
    name: "teaching-vacancies",
    most: 600,
    read: readTeachingVacancy,
    async *pages() {
      for (let page = 1; page <= PAGES; page++) {
        const answer = await read(`jobs.json?page=${page}`);
        if (!Array.isArray(answer?.data))
          throw new Error("Teaching Vacancies answered without a list of jobs");
        yield answer.data as unknown[];
        const last = reader(answer.meta).number("totalPages") ?? 0;
        if (page >= last) break;
      }
    },
    checkSize: 1,
    async check([sourceId]) {
      const job = await read(`jobs/${encodeURIComponent(sourceId!)}.json`);
      // Past its closing date a job is still there, and `read` refuses it.
      return new Map([[sourceId!, job ? { job } : ("closed" as const)]]);
    },
  };
}
