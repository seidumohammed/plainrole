/** One line of text: no control characters, and single spaces. */
export const oneLine = (text: string) =>
  text
    .normalize("NFC")
    .replace(/[\p{Cc}\s]+/gu, " ")
    .trim();

/** Text that may have several lines, such as a description. */
export const manyLines = (text: string) =>
  text
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[^\P{Cc}\n]/gu, " ")
    .trim();

/** Form fields as plain text. A file or a missing field becomes "". */
export const readField = (form: FormData, name: string): string => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

export type FieldErrors = Record<string, string>;
