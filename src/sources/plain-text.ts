/**
 * Turns the HTML of an outside job into plain lines. The page then writes
 * those lines as text, so nothing from outside can run as part of the site.
 * "## " starts a heading and "- " a point in a list.
 */
const names: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  bull: "•",
  hellip: "…",
  middot: "·",
  euro: "€",
  pound: "£",
  trade: "™",
  reg: "®",
  copy: "©",
};

const decode = (text: string) =>
  text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, name: string) => {
    if (!name.startsWith("#")) return names[name.toLowerCase()] ?? whole;
    const hex = /^#x/i.test(name);
    const code = parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
    return code > 31 && code < 0x110000 && !(code >= 0xd800 && code < 0xe000)
      ? String.fromCodePoint(code)
      : " ";
  });

/** One line of text, without tags or characters the database cannot keep. */
export const plainLine = (html: string) =>
  decode(html.replace(/<[^<>]*>/g, ""))
    .replace(/[\p{Cc}\p{Zl}\p{Zp}\s\u200b\ufeff]+/gu, " ")
    .trim();

const LONGEST = 20_000;

export function plainText(html: string): string {
  const marked = html
    .slice(0, LONGEST * 5)
    .replace(/<(script|style)\b[\s\S]*?(<\/\1\s*>|$)/gi, "")
    .replace(/[\r\n]+/g, " ")
    // A paragraph that is all bold is a heading in everything but name.
    .replace(
      /<p[^<>]*>\s*<(strong|b)>([^<]{2,80})<\/\1>\s*:?\s*<\/p>/gi,
      "\n## $2\n",
    )
    .replace(/<h[1-6][^<>]*>/gi, "\n## ")
    .replace(/<li[^<>]*>\s*(<p[^<>]*>)?/gi, "\n- ")
    .replace(
      /<\/?(p|div|ul|ol|li|h[1-6]|br|hr|table|tr|blockquote)\b[^<>]*>/gi,
      "\n",
    );
  const lines = marked
    .split("\n")
    .map(plainLine)
    .map((line) =>
      line.replace(/^(## )(.*?):$/, "$1$2").replace(/^[•·]\s*/, "- "),
    )
    .filter((line) => line && line !== "##" && line !== "-");
  let text = "";
  for (const line of lines) {
    if (text.length + line.length > LONGEST) break;
    text += `${line}\n`;
  }
  return text.trimEnd();
}
