/** Shared with the pages, so this file must import nothing private. */
export const sources = {
  himalayas: { label: "Himalayas", home: "https://himalayas.app" },
  jobicy: { label: "Jobicy", home: "https://jobicy.com" },
  "teaching-vacancies": {
    label: "Teaching Vacancies",
    home: "https://teaching-vacancies.service.gov.uk",
  },
} as const;

export type SourceName = keyof typeof sources;

export const isSource = (name: unknown): name is SourceName =>
  typeof name === "string" && Object.hasOwn(sources, name);

/** What a platform asks us to say beside its jobs. */
export const sourceLicence = (name: string) =>
  name === "teaching-vacancies"
    ? {
        name: "Open Government Licence v3.0",
        link: "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
      }
    : null;

export const sourceLabel = (name: string) =>
  isSource(name) ? sources[name].label : name;
