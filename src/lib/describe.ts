/** Puts a search into words. */
import { CATEGORIES, findKind } from "./categories";
import { usedParts, type Filters, type Part } from "./filters";
import {
  contractLabel,
  countryName,
  hoursLabel,
  levelLabel,
  perPeriod,
  postedLabel,
  workplaceLabel,
} from "./format";

export const placeName = (filters: Filters) =>
  filters.city ?? (filters.country ? countryName(filters.country) : null);

/** Names one part of a search, for "Remove ...". */
export function partName(filters: Filters, part: Part): string {
  switch (part) {
    case "words":
      return `the words "${filters.words}"`;
    case "place":
      return placeName(filters)!;
    case "category":
      return filters.kinds.length
        ? filters.kinds.map((kind) => findKind(kind)!.label).join(" or ")
        : CATEGORIES[filters.category!].label;
    case "work":
      return filters.work.map((value) => workplaceLabel[value]).join(" or ");
    case "hours":
      return filters.hours.map((value) => hoursLabel[value!]).join(" or ");
    case "contract":
      return filters.contract.map((value) => contractLabel[value]).join(" or ");
    case "level":
      return filters.level.map((value) => levelLabel[value]).join(" or ");
    case "pay":
      return "the pay filter";
    case "posted":
      return `"${postedLabel(filters.postedDays)}"`;
  }
}

/** The whole search in one line: "Technology; Ghana; Part time". */
export const searchName = (filters: Filters): string =>
  usedParts(filters)
    .map((part) => {
      if (part === "words") return `"${filters.words}"`;
      if (part !== "pay") return partName(filters, part);
      const { currency, period } = filters.pay!;
      return filters.payMin
        ? `pay of ${currency} ${filters.payMin.toLocaleString("en-GB")} or more ${perPeriod[period]}`
        : `pay in ${currency} ${perPeriod[period]}`;
    })
    .join("; ");
