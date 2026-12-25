/** Invented companies. Each name was checked with a web search. */

export const markets = {
  GB: { currency: "GBP", factor: 1, period: "year" },
  IE: { currency: "EUR", factor: 1.25, period: "year" },
  DE: { currency: "EUR", factor: 1.35, period: "year" },
  NL: { currency: "EUR", factor: 1.3, period: "year" },
  US: { currency: "USD", factor: 1.9, period: "year" },
  CA: { currency: "CAD", factor: 1.9, period: "year" },
  AU: { currency: "AUD", factor: 2.1, period: "year" },
  ZA: { currency: "ZAR", factor: 10, period: "month" },
  KE: { currency: "KES", factor: 50, period: "month" },
  GH: { currency: "GHS", factor: 3, period: "month" },
} as const;

export type Country = keyof typeof markets;
export type Sector =
  "office" | "shop" | "software" | "design" | "finance" | "hospitality";

type Office = { city: string; country: Country; timeZone: string };

const place = (city: string, country: Country, timeZone: string): Office => ({
  city,
  country,
  timeZone,
});

export const sampleCompanies: {
  slug: string;
  name: string;
  sector: Sector;
  industry: string;
  tagline: string;
  about: string;
  teamSize: string;
  offices: [Office, ...Office[]];
}[] = [
  {
    slug: "bramwick",
    name: "Bramwick Office Services",
    sector: "office",
    industry: "Office services",
    tagline: "Reception, post and meeting rooms for shared offices.",
    about:
      "Bramwick runs the front desk for buildings that several businesses share. We answer the phones, sort the post, book the rooms and notice when the lift is making that noise again.",
    teamSize: "50 to 200 people",
    offices: [
      place("Leeds", "GB", "Europe/London"),
      place("Dublin", "IE", "Europe/Dublin"),
    ],
  },
  {
    slug: "tandry-voss",
    name: "Tandry & Voss",
    sector: "office",
    industry: "Office services",
    tagline: "Payroll and paperwork for small employers.",
    about:
      "Employers with fewer than fifty staff send us their hours, contracts and questions. We send back correct payslips and plain answers. Most clients have been with us for years, and we would like to keep it that way.",
    teamSize: "10 to 50 people",
    offices: [
      place("Accra", "GH", "Africa/Accra"),
      place("Nairobi", "KE", "Africa/Nairobi"),
    ],
  },
  {
    slug: "pellbrook",
    name: "Pellbrook Stores",
    sector: "shop",
    industry: "Shops",
    tagline: "Neighbourhood shops that stock what the street asks for.",
    about:
      "Each Pellbrook shop chooses a fifth of its own shelves. Staff keep a list of what people ask for, and the list decides what arrives next month.",
    teamSize: "200 to 500 people",
    offices: [
      place("Manchester", "GB", "Europe/London"),
      place("Bristol", "GB", "Europe/London"),
      place("Cork", "IE", "Europe/Dublin"),
    ],
  },
  {
    slug: "larkmere",
    name: "Larkmere Home",
    sector: "shop",
    industry: "Shops",
    tagline: "Lamps, linen and kitchen things, sold by people who use them.",
    about:
      "Larkmere sells ordinary things for the home in four shops and online. New staff take a few products home before they sell them, because customers can tell.",
    teamSize: "50 to 200 people",
    offices: [
      place("Toronto", "CA", "America/Toronto"),
      place("Melbourne", "AU", "Australia/Melbourne"),
    ],
  },
  {
    slug: "oakhollow",
    name: "Oakhollow Software",
    sector: "software",
    industry: "Software",
    tagline: "Booking software for clinics and salons.",
    about:
      "Our software fills appointment books. It reminds people, moves cancelled slots and tells the front desk who is late. Six small teams each look after one part of it, including when it breaks.",
    teamSize: "50 to 200 people",
    offices: [
      place("Berlin", "DE", "Europe/Berlin"),
      place("Edinburgh", "GB", "Europe/London"),
    ],
  },
  {
    slug: "quillfern",
    name: "Quillfern Systems",
    sector: "software",
    industry: "Software",
    tagline: "Tools that help support teams answer the same question once.",
    about:
      "Quillfern finds the questions customers keep asking and helps support teams write one good answer. We are a small company that writes things down and holds few meetings.",
    teamSize: "10 to 50 people",
    offices: [
      place("Austin", "US", "America/Chicago"),
      place("Cape Town", "ZA", "Africa/Johannesburg"),
    ],
  },
  {
    slug: "harrowdene",
    name: "Studio Harrowdene",
    sector: "design",
    industry: "Design",
    tagline: "Signs and wayfinding for places people get lost in.",
    about:
      "Hospitals, stations and universities ask us why visitors cannot find the right door. We walk the route, watch people take it, and then design the signs.",
    teamSize: "10 to 50 people",
    offices: [
      place("Rotterdam", "NL", "Europe/Amsterdam"),
      place("Glasgow", "GB", "Europe/London"),
    ],
  },
  {
    slug: "marlpit",
    name: "Marlpit Design",
    sector: "design",
    industry: "Design",
    tagline: "Packaging that opens without scissors.",
    about:
      "Marlpit designs boxes, labels and leaflets. Every pack is tested by people who have never seen it, and it goes back to the drawing board if they reach for a knife.",
    teamSize: "Fewer than 10 people",
    offices: [
      place("Cape Town", "ZA", "Africa/Johannesburg"),
      place("Amsterdam", "NL", "Europe/Amsterdam"),
    ],
  },
  {
    slug: "fennimore-dray",
    name: "Fennimore & Dray",
    sector: "finance",
    industry: "Finance",
    tagline: "Accountants for family businesses.",
    about:
      "We keep the books for bakeries, garages and builders. Clients speak to the same person every time, and that person explains the numbers without jargon.",
    teamSize: "50 to 200 people",
    offices: [
      place("Leeds", "GB", "Europe/London"),
      place("Birmingham", "GB", "Europe/London"),
    ],
  },
  {
    slug: "corvane",
    name: "Corvane Finance",
    sector: "finance",
    industry: "Finance",
    tagline: "Equipment loans for small workshops.",
    about:
      "Corvane lends money for ovens, lathes and sewing machines. A person reads every application, and we say no quickly when the answer is no.",
    teamSize: "50 to 200 people",
    offices: [
      place("Nairobi", "KE", "Africa/Nairobi"),
      place("Accra", "GH", "Africa/Accra"),
      place("Chicago", "US", "America/Chicago"),
    ],
  },
  {
    slug: "thistledown",
    name: "The Thistledown Rooms",
    sector: "hospitality",
    industry: "Hospitality",
    tagline: "Three small hotels with good breakfasts.",
    about:
      "None of our hotels has more than thirty rooms, so staff learn guests' names. Rotas are published three weeks ahead and we do not change them without asking.",
    teamSize: "50 to 200 people",
    offices: [
      place("Bath", "GB", "Europe/London"),
      place("Galway", "IE", "Europe/Dublin"),
    ],
  },
  {
    slug: "saltmarrow",
    name: "Saltmarrow Kitchens",
    sector: "hospitality",
    industry: "Hospitality",
    tagline: "Workplace lunches cooked the same morning.",
    about:
      "Our kitchens start at six and deliver lunch to offices by noon. The menu changes weekly, the team eats together at two, and nobody works evenings.",
    teamSize: "50 to 200 people",
    offices: [
      place("Vancouver", "CA", "America/Vancouver"),
      place("Sydney", "AU", "Australia/Sydney"),
    ],
  },
];
