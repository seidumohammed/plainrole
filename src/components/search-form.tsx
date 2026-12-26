"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useOptimistic,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import type { Choices } from "@/db/search";
import { categories, kindsOf, type Category } from "@/lib/categories";
import {
  CONTRACTS,
  HOURS,
  jobsAddress,
  LEVELS,
  POSTED,
  readFilters,
  usedParts,
  without,
  WORKPLACES,
  type Filters,
} from "@/lib/filters";
import {
  contractLabel,
  countryName,
  hoursLabel,
  levelLabel,
  perPeriod,
  postedLabel,
  workplaceLabel,
} from "@/lib/format";

/** A text box that also follows the address, such as after "Back". */
function TextBox({
  value,
  ...rest
}: { value: string } & Omit<React.ComponentProps<"input">, "onChange">) {
  const [text, setText] = useState(value);
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setText(value);
  }
  return (
    <input {...rest} value={text} onChange={(e) => setText(e.target.value)} />
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend>{title}</legend>
      {children}
    </fieldset>
  );
}

/**
 * The search form. The address decides everything it shows, so links, the
 * back button and a shared address all agree. Without JavaScript it is a
 * plain form that leads to the same addresses.
 */
export function SearchForm({
  filters,
  choices,
  children,
}: {
  filters: Filters;
  choices: Choices;
  children: ReactNode;
}) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  // Shows a tick at once, while the new results are on their way.
  const [shown, setShown] = useOptimistic(filters);
  const [open, setOpen] = useState(false);

  const search = (form: HTMLFormElement) => {
    const values: Record<string, string[]> = {};
    for (const [name, value] of new FormData(form))
      (values[name] ??= []).push(String(value));
    const next = readFilters(values);
    startTransition(() => {
      setShown(next);
      router.push(jobsAddress(next), { scroll: false });
    });
  };
  const choose = (event: { currentTarget: { form: HTMLFormElement | null } }) =>
    event.currentTarget.form && search(event.currentTarget.form);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setOpen(false);
    search(event.currentTarget);
  };

  const tick = (
    name: string,
    value: string,
    label: string,
    ticked: boolean,
    group = name,
  ) => (
    <label className="choice" key={value}>
      <input
        type="checkbox"
        name={name}
        value={value}
        checked={ticked}
        onChange={choose}
      />
      <span>{label}</span>
      <Found jobs={choices.counts[`${group}:${value}`] ?? 0} />
    </label>
  );

  const inCategory = (category: Category) =>
    kindsOf(category).reduce(
      (sum, { value }) => sum + (choices.counts[`category:${value}`] ?? 0),
      0,
    );
  const place = shown.country
    ? shown.city
      ? `${shown.country}:${shown.city}`
      : shown.country
    : "";
  const usualSort = shown.words ? "best" : "newest";
  const pay = shown.pay ? `${shown.pay.currency}-${shown.pay.period}` : "";
  const countries = choices.places
    .filter((option) => !option.city)
    .map((option) => ({ ...option, name: countryName(option.country) }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
  const cities = (country: string) =>
    choices.places
      .filter((option) => option.city && option.country === country)
      .sort((a, b) => a.city!.localeCompare(b.city!, "en"));
  const placeListed = choices.places.some(
    (o) => (o.city ? `${o.country}:${o.city}` : o.country) === place,
  );
  const payListed = choices.pay.some(
    (o) => `${o.currency}-${o.period}` === pay,
  );
  const used = usedParts(shown).filter(
    (part) => part !== "words" && part !== "place",
  ).length;
  const cleared = used
    ? usedParts(shown)
        .filter((part) => part !== "words" && part !== "place")
        .reduce(without, shown)
    : null;

  return (
    <form
      action="/jobs"
      role="search"
      aria-label="Jobs"
      onSubmit={submit}
      aria-busy={busy}
    >
      <div className="search-bar">
        <label>
          <span>Job title, skill or company</span>
          <TextBox
            type="search"
            name="q"
            maxLength={100}
            autoComplete="off"
            value={shown.words}
          />
        </label>
        <label>
          <span>Place</span>
          <select name="place" value={place} onChange={choose}>
            <option value="">Anywhere</option>
            {place && !placeListed && (
              <option value={place}>
                {shown.city ?? countryName(shown.country!)} (
                {shown.city ? 0 : choices.worldwide})
              </option>
            )}
            {countries.map(({ country, name, jobs }) =>
              cities(country).length === 0 ? (
                // A browser can spell a country name differently from the server.
                <option key={country} value={country} suppressHydrationWarning>
                  {name} ({jobs})
                </option>
              ) : (
                <optgroup key={country} label={name}>
                  <option value={country} suppressHydrationWarning>
                    All of {name} ({jobs})
                  </option>
                  {cities(country).map((option) => (
                    <option
                      key={option.city}
                      value={`${country}:${option.city}`}
                    >
                      {option.city} ({option.jobs})
                    </option>
                  ))}
                </optgroup>
              ),
            )}
          </select>
        </label>
        <button className="button">Search</button>
      </div>

      <div className="search-layout">
        <div className="filters">
          <button
            type="button"
            className="show-filters"
            aria-expanded={open}
            aria-controls="filters"
            onClick={() => setOpen(!open)}
          >
            {open ? "Hide filters" : "Show filters"}
            {used > 0 && ` (${used} in use)`}
          </button>
          <div id="filters" className={open ? "open" : undefined}>
            <h2 className="sr-only">Filters</h2>
            {cleared && (
              <p>
                <Link href={jobsAddress(cleared)} scroll={false}>
                  Clear filters
                </Link>
              </p>
            )}
            <Group title="Kind of work">
              <label className="field">
                <span>Category</span>
                <select
                  name="category"
                  value={shown.category ?? ""}
                  onChange={choose}
                >
                  <option value="">All</option>
                  {categories.map(({ value, label }) => (
                    <option key={value} value={value}>
                      {label} ({inCategory(value)})
                    </option>
                  ))}
                </select>
              </label>
              {shown.category &&
                kindsOf(shown.category).map(({ value, label }) =>
                  tick(
                    "kind",
                    value,
                    label,
                    shown.kinds.includes(value),
                    "category",
                  ),
                )}
            </Group>
            <Group title="Where you work">
              {WORKPLACES.map((value) =>
                tick(
                  "work",
                  value,
                  workplaceLabel[value],
                  shown.work.includes(value),
                ),
              )}
              <p className="quiet hint">
                Choosing a country above also finds remote jobs that are open to
                people there.
              </p>
            </Group>
            <Group title="Hours">
              {HOURS.map((value) =>
                tick(
                  "hours",
                  value,
                  hoursLabel[value],
                  shown.hours.includes(value),
                ),
              )}
            </Group>
            <Group title="Pay">
              <label className="field">
                <span>Currency</span>
                <select name="pay" value={pay} onChange={choose}>
                  <option value="">Any</option>
                  {pay && !payListed && (
                    <option value={pay}>
                      {shown.pay!.currency} {perPeriod[shown.pay!.period]} (0)
                    </option>
                  )}
                  {[...choices.pay]
                    .sort((a, b) =>
                      `${a.currency}${a.period}`.localeCompare(
                        `${b.currency}${b.period}`,
                      ),
                    )
                    .map(({ currency, period, jobs }) => (
                      <option
                        key={`${currency}-${period}`}
                        value={`${currency}-${period}`}
                      >
                        {currency} {perPeriod[period as "hour"]} ({jobs})
                      </option>
                    ))}
                </select>
              </label>
              {shown.pay ? (
                <label className="field">
                  <span>
                    At least ({shown.pay.currency} {perPeriod[shown.pay.period]}
                    )
                  </span>
                  <TextBox
                    name="from"
                    inputMode="numeric"
                    maxLength={7}
                    autoComplete="off"
                    value={shown.payMin ? String(shown.payMin) : ""}
                    onBlur={(event) => {
                      const before = shown.payMin ? String(shown.payMin) : "";
                      if (event.currentTarget.value !== before) choose(event);
                    }}
                  />
                </label>
              ) : (
                <p className="quiet hint">
                  Choose a currency to set an amount. We do not convert pay.
                </p>
              )}
            </Group>
            <Group title="Level">
              {LEVELS.map((value) =>
                tick(
                  "level",
                  value,
                  levelLabel[value],
                  shown.level.includes(value),
                ),
              )}
            </Group>
            <Group title="Contract">
              {CONTRACTS.map((value) =>
                tick(
                  "contract",
                  value,
                  contractLabel[value],
                  shown.contract.includes(value),
                ),
              )}
            </Group>
            <Group title="Posted">
              {[null, ...POSTED].map((days) => (
                <label className="choice" key={days ?? "any"}>
                  <input
                    type="radio"
                    name="posted"
                    value={days ?? ""}
                    checked={shown.postedDays === days}
                    onChange={choose}
                  />
                  <span>{postedLabel(days)}</span>
                  {days && (
                    <Found jobs={choices.counts[`posted:${days}`] ?? 0} />
                  )}
                </label>
              ))}
            </Group>
            <button className="button">Show results</button>
          </div>
        </div>

        <div className="results">
          <label className="sort">
            <span>Sort by</span>
            {/* The usual order has no value, so it can follow the words:
                "Best match" with words and "Newest" without. */}
            <select
              name="sort"
              value={shown.sort === usualSort ? "" : shown.sort}
              onChange={choose}
            >
              <option value="">{shown.words ? "Best match" : "Newest"}</option>
              {shown.words && <option value="newest">Newest</option>}
              <option value="closing">Closing soonest</option>
            </select>
          </label>
          {children}
        </div>
      </div>
    </form>
  );
}

function Found({ jobs }: { jobs: number }) {
  return (
    <span className="found">
      {jobs}
      <span className="sr-only">{jobs === 1 ? " job" : " jobs"}</span>
    </span>
  );
}
