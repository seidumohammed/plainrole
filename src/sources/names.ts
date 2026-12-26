/** Shared with the pages, so this file must import nothing private. */
export const sources = {
  himalayas: { label: "Himalayas", home: "https://himalayas.app" },
  jobicy: { label: "Jobicy", home: "https://jobicy.com" },
} as const;

export type SourceName = keyof typeof sources;

export const isSource = (name: unknown): name is SourceName =>
  typeof name === "string" && Object.hasOwn(sources, name);

export const sourceLabel = (name: string) =>
  isSource(name) ? sources[name].label : name;
