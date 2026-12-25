import { countryName } from "./format";

/** The two-letter country codes of ISO 3166, and XK, in wide use for Kosovo. */
const COUNTRY_CODES =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW".split(
    " ",
  );

export const CURRENCIES = [
  ..."AED AUD BRL CAD CHF CNY DKK EGP EUR GBP GHS HKD INR JPY KES KRW MAD".split(
    " ",
  ),
  ..."MXN NGN NOK NZD PLN QAR RWF SAR SEK SGD TZS UGX USD XAF XOF ZAR ZMW".split(
    " ",
  ),
];

const timeZones = [...Intl.supportedValuesOf("timeZone"), "UTC"];
const zones = new Set(timeZones);
const countries = new Set(COUNTRY_CODES);

export const isCountry = (code: string) => countries.has(code);

const letters = (name: string) =>
  name
    // "Congo, The Democratic Republic of the" and "Sint Maarten (Dutch part)".
    .replace(/^(.*), (?!.* and )(.*)$/, "$2 $1")
    .replace(/\(.*\)/, "")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/\b(saint|the)\b/g, (word) => (word === "saint" ? "st" : ""))
    .replace(/[^a-z]/g, "");
const byName = new Map(
  ["en-GB", "en-US"].flatMap((language) => {
    const names = new Intl.DisplayNames(language, { type: "region" });
    return COUNTRY_CODES.map((code) => [letters(names.of(code)!), code]);
  }),
);
for (const [name, code] of Object.entries({
  Turkey: "TR",
  "Hong Kong": "HK",
  Macau: "MO",
  Burma: "MM",
  Myanmar: "MM",
  "Czech Republic": "CZ",
  "Ivory Coast": "CI",
  Swaziland: "SZ",
  Macedonia: "MK",
  Palestine: "PS",
  UK: "GB",
  USA: "US",
  UAE: "AE",
  "Cape Verde": "CV",
  "East Timor": "TL",
  "Brunei Darussalam": "BN",
  "Lao People's Democratic Republic": "LA",
  "Cabo Verde": "CV",
  "Syrian Arab Republic": "SY",
  "Russian Federation": "RU",
  "Viet Nam": "VN",
  "Korea, Republic of": "KR",
  "Korea, Democratic People's Republic of": "KP",
  "Iran, Islamic Republic of": "IR",
  "Tanzania, United Republic of": "TZ",
  "Moldova, Republic of": "MD",
  "Bolivia, Plurinational State of": "BO",
  "Venezuela, Bolivarian Republic of": "VE",
  "Micronesia, Federated States of": "FM",
  "Taiwan, Province of China": "TW",
  "Palestine, State of": "PS",
  "Virgin Islands, British": "VG",
  "Virgin Islands, U.S.": "VI",
  "Holy See": "VA",
  "Heard Island and McDonald Islands": "HM",
  "United States Minor Outlying Islands": "UM",
  "Bonaire, Sint Eustatius and Saba": "BQ",
  "Saint Helena, Ascension and Tristan da Cunha": "SH",
  Congo: "CG",
  "Republic of the Congo": "CG",
  "Democratic Republic of the Congo": "CD",
}))
  byName.set(letters(name), code);

/** "Ghana" or "gh" becomes "GH". Null when it is not a country. */
export const countryCode = (name: string): string | null =>
  isCountry(name.trim().toUpperCase())
    ? name.trim().toUpperCase()
    : (byName.get(letters(name)) ?? null);

export const isTimeZone = (name: string) => zones.has(name);

/** The same letters the place filter in the address accepts. */
export const isCity = (name: string) =>
  /^[\p{L}\p{M}][\p{L}\p{M}' .-]{0,59}$/u.test(name);

export type Option = { value: string; label: string };

/** Choices for a form. The server makes them, so names always match. */
export const countryOptions = (): Option[] =>
  COUNTRY_CODES.map((value) => ({ value, label: countryName(value) })).sort(
    (a, b) => a.label.localeCompare(b.label, "en"),
  );

export const timeZoneOptions = (): Option[] =>
  [...new Set(timeZones)]
    .sort()
    .map((value) => ({ value, label: value.replaceAll("_", " ") }));
