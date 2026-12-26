import { and, asc, count, desc, eq, gte, sql, type SQL } from "drizzle-orm";
import { kindsOf } from "@/lib/categories";
import { POSTED, usedParts, type Filters, type Part } from "@/lib/filters";
import { smallUnits } from "@/lib/format";
import type { Database } from "./client";
import { isOpen, listed, newestFirst } from "./queries";
import { companies, jobs } from "./schema";

export const PAGE_SIZE = 20;

type Reads = Pick<Database, "select" | "execute">;

/** What the visitor's words became after dropping and correcting some. */
export type Words = { query: string; shown: string; corrected: boolean };

/**
 * Turns typed words into a search. A word that no open job contains is
 * replaced by the most similar word from titles, skills and company names.
 */
export async function understandWords(
  db: Reads,
  typed: string,
  correct = true,
): Promise<Words | null> {
  const list = typed
    .toLowerCase()
    .split(/[\s,;/]+/)
    .map((word) => word.replace(/['\\"]/g, ""))
    .filter(Boolean)
    .slice(0, 8);
  if (list.length === 0) return null;

  type Row = {
    word: string;
    query: string;
    found: boolean;
    better: string | null;
    betterQuery: string | null;
  };
  // search_term() is in the migrations. It gives null for words such as "the".
  const { rows } = await db.execute<Row>(sql`
    select typed.word, term.query::text as query, term.found,
      closest.word as better,
      search_term(closest.word)::text as "betterQuery"
    from unnest(${sql.param(list)}::text[]) with ordinality as typed(word, place)
    cross join lateral (
      select search_term(typed.word) as query,
        exists (
          select 1 from ${jobs}
          where ${isOpen} and ${jobs.search} @@ search_term(typed.word)
        ) as found
    ) as term
    left join lateral (
      select word from search_words
      where ${correct} and not term.found and word % typed.word
        and similarity(word, typed.word) >= 0.4
      order by similarity(word, typed.word) desc, word
      limit 1
    ) as closest on true
    where term.query is not null
    order by typed.place`);
  if (rows.length === 0) return null;
  return {
    query: rows.map((row) => `(${row.betterQuery ?? row.query})`).join(" & "),
    shown: rows.map((row) => row.better ?? row.word).join(" "),
    corrected: rows.some((row) => row.better !== null),
  };
}

const oneOf = (column: SQL, values: unknown[]) =>
  sql`${column}::text = any(${sql.param(values)}::text[])`;

/** AI training jobs are shown only to somebody who picks that category. */
const notAiTraining = sql`${jobs.kind} <> 'ai_training'`;

/** One condition for each part of the search that is in use. */
function conditions(filters: Filters, words: Words | null) {
  const used: Partial<Record<Part, SQL>> = {};
  if (words) used.words = sql`${jobs.search} @@ ${words.query}::tsquery`;
  if (filters.country)
    used.place = filters.city
      ? and(eq(jobs.country, filters.country), eq(jobs.city, filters.city))
      : // Somebody in Ghana can do every remote job that is open to Ghana.
        sql`(${jobs.country} = ${filters.country}
          or ${jobs.remoteCountries} @> array[${filters.country}]::text[]
          or ${jobs.workplace} = 'remote_worldwide')`;
  used.category = filters.category
    ? oneOf(
        sql`${jobs.kind}`,
        filters.kinds.length
          ? filters.kinds
          : kindsOf(filters.category).map(({ value }) => value),
      )
    : notAiTraining;
  if (filters.work.length)
    used.work = oneOf(sql`${jobs.workplace}`, filters.work);
  if (filters.hours.length)
    used.hours = oneOf(sql`${jobs.hours}`, filters.hours);
  if (filters.contract.length)
    used.contract = oneOf(sql`${jobs.contract}`, filters.contract);
  if (filters.level.length)
    used.level = oneOf(sql`${jobs.level}`, filters.level);
  if (filters.pay)
    used.pay = and(
      eq(jobs.currency, filters.pay.currency),
      eq(jobs.payPeriod, filters.pay.period),
      // The top of the range counts: the job can pay this much.
      filters.payMin
        ? gte(jobs.payMax, filters.payMin * smallUnits(filters.pay.currency))
        : undefined,
    );
  if (filters.postedDays)
    used.posted = sql`${jobs.publishedAt} > now() - make_interval(days => ${filters.postedDays}::int)`;
  return used;
}

export function findJobs(
  db: Database,
  filters: Filters,
  words: Words | null,
  page = 1,
  size = PAGE_SIZE,
) {
  const order =
    filters.sort === "closing"
      ? [asc(jobs.closesAt), asc(jobs.id)]
      : filters.sort === "best" && words
        ? [
            desc(sql`ts_rank(${jobs.search}, ${words.query}::tsquery)`),
            ...newestFirst,
          ]
        : newestFirst;
  return db
    .select(listed)
    .from(jobs)
    .leftJoin(companies, eq(companies.id, jobs.companyId))
    .where(and(isOpen, ...Object.values(conditions(filters, words))))
    .orderBy(...order)
    .limit(size)
    .offset((page - 1) * size);
}

/** Jobs that came between two moments, for an alert. */
export async function findNewJobs(
  db: Reads,
  filters: Filters,
  words: Words | null,
  { since, until }: { since: Date; until: Date },
  most: number,
) {
  // A job from another site can be older there than it is here.
  const came = sql`greatest(${jobs.publishedAt}, ${jobs.createdAt})`;
  const found = await db
    .select({ ...listed, total: sql<number>`count(*) over ()`.mapWith(Number) })
    .from(jobs)
    .leftJoin(companies, eq(companies.id, jobs.companyId))
    .where(
      and(
        isOpen,
        sql`${came} > ${since} and ${came} <= ${until}`,
        ...Object.values(conditions(filters, words)),
      ),
    )
    .orderBy(...newestFirst)
    .limit(most);
  return { jobs: found, total: found[0]?.total ?? 0 };
}

export type ListedJob = Awaited<ReturnType<typeof findJobs>>[number];

export async function countOpenJobs(db: Database) {
  const [row] = await db.select({ jobs: count() }).from(jobs).where(isOpen);
  return row?.jobs ?? 0;
}

export type Choices = {
  total: number;
  /** Jobs left for each choice, such as counts["hours:part_time"]. */
  counts: Record<string, number>;
  /** A country includes the remote jobs that are open to it. */
  places: { country: string; city: string | null; jobs: number }[];
  worldwide: number;
  pay: { currency: string; period: string; jobs: number }[];
};

/**
 * Counts what every choice would leave. A group ignores its own ticks: with
 * "Full time" ticked, "Part time" still shows how many jobs ticking it adds.
 *
 * Jobs that agree on every filter are first folded into one row with a count.
 * Each group then adds up a few hundred rows instead of reading every job.
 */
export async function countChoices(
  db: Database,
  filters: Filters,
  words: Words | null,
): Promise<Choices> {
  const { words: text, ...used } = conditions(filters, words);
  const parts = Object.keys(used) as Exclude<Part, "words">[];
  const flags = parts.map(
    (part) => sql`, (${used[part]}) as ${sql.identifier(`in_${part}`)}`,
  );
  const allBut = (own?: Part) => {
    const others = parts
      .filter((part) => part !== own)
      .map((part) => sql.identifier(`in_${part}`));
    return others.length ? sql.join(others, sql` and `) : sql`true`;
  };
  const group = (part: Part, column: string) => sql`
    select ${part}::text as part, ${sql.identifier(column)}::text as value,
      null::text as detail, sum(jobs)::int as jobs
    from matching where ${allBut(part)} group by ${sql.identifier(column)}`;
  const posted = POSTED.map(
    (days) => sql`
    select 'posted', ${String(days)}::text, null, coalesce(sum(jobs), 0)::int
    from matching where ${allBut("posted")} and ${sql.identifier(`last_${days}`)}`,
  );

  const recent = POSTED.map(
    (days) => sql`,
        ${jobs.publishedAt} > now() - make_interval(days => ${days}::int)
          as ${sql.identifier(`last_${days}`)}`,
  );
  const columns = 10 + POSTED.length + parts.length;
  const eachColumn = sql.raw(
    Array.from({ length: columns }, (_, n) => n + 1).join(", "),
  );

  type Row = {
    part: string;
    value: string;
    detail: string | null;
    jobs: number;
  };
  const { rows } = await db.execute<Row>(sql`
    with matching as materialized (
      select ${jobs.hours}, ${jobs.contract}, ${jobs.level},
        ${jobs.workplace}, ${jobs.country}, ${jobs.city}, ${jobs.currency},
        ${jobs.payPeriod}, ${jobs.kind}, ${jobs.remoteCountries}
        ${sql.join([...recent, ...flags], sql``)}, count(*) as jobs
      from ${jobs} where ${isOpen} ${text ? sql`and ${text}` : sql``}
      group by ${eachColumn}
    )
    ${group("hours", "hours")}
    union all ${group("contract", "contract")}
    union all ${group("level", "level")}
    union all ${group("work", "workplace")}
    union all ${group("category", "kind")}
    union all select 'place', country, city, sum(jobs)::int
      from matching where ${allBut("place")} and city is not null
      group by country, city
    union all select 'place', place, null, sum(jobs)::int
      from matching cross join lateral unnest(
        case when country is null then remote_countries else array[country::text] end
      ) as place
      where ${allBut("place")} group by place
    union all select 'worldwide', '', null, coalesce(sum(jobs), 0)::int
      from matching where ${allBut("place")} and workplace = 'remote_worldwide'
    union all select 'pay', currency, pay_period::text, sum(jobs)::int
      from matching where ${allBut("pay")} group by currency, pay_period
    union all ${sql.join(posted, sql` union all `)}
    union all select 'total', '', null, coalesce(sum(jobs), 0)::int
      from matching where ${allBut()}`);

  const choices: Choices = {
    total: 0,
    counts: {},
    places: [],
    worldwide: 0,
    pay: [],
  };
  for (const { part, value, detail, jobs: found } of rows) {
    if (part === "total") choices.total = found;
    else if (part === "worldwide") choices.worldwide = found;
    else if (part === "place")
      choices.places.push({ country: value, city: detail, jobs: found });
    else if (part === "pay")
      choices.pay.push({ currency: value, period: detail!, jobs: found });
    else choices.counts[`${part}:${value}`] = found;
  }
  for (const place of choices.places)
    if (!place.city) place.jobs += choices.worldwide;
  return choices;
}

/** For an empty result: how many jobs appear if one part is removed. */
export async function waysOut(
  db: Database,
  filters: Filters,
  words: Words | null,
): Promise<{ part: Part; jobs: number }[]> {
  const used = conditions(filters, words);
  const parts = usedParts(filters).filter((part) => used[part]);
  if (parts.length < 2) return [];
  const all = Object.keys(used) as Part[];
  const counts = parts.map((part) => {
    const others = all
      .filter((other) => other !== part)
      .map((other) => used[other]);
    if (part === "category") others.push(notAiTraining);
    return sql`count(*) filter (where ${and(...others)})::int
      as ${sql.identifier(part)}`;
  });
  const { rows } = await db.execute<Record<string, number>>(
    sql`select ${sql.join(counts, sql`, `)} from ${jobs} where ${isOpen}`,
  );
  return parts
    .map((part) => ({ part, jobs: rows[0]?.[part] ?? 0 }))
    .filter((way) => way.jobs > 0)
    .sort((a, b) => b.jobs - a.jobs);
}

export async function searchJobs(db: Database, filters: Filters, page = 1) {
  const words = await understandWords(db, filters.words);
  const [found, choices] = await Promise.all([
    findJobs(db, filters, words, page),
    countChoices(db, filters, words),
  ]);
  return {
    jobs: found,
    choices,
    words,
    pages: Math.max(1, Math.ceil(choices.total / PAGE_SIZE)),
    waysOut: choices.total === 0 ? await waysOut(db, filters, words) : [],
  };
}
