/**
 * Looks inside an upload to see what it is. The name and the type that a
 * browser sends can say anything.
 */
import { oneLine } from "@/lib/text";
import { LARGEST_FILE, LARGEST_MB } from "./limits";

const kinds = {
  pdf: { ending: ".pdf", type: "application/pdf" },
  docx: {
    ending: ".docx",
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
};

export type CheckedFile = { name: string; type: string; bytes: Buffer };

/** The names in a zip file, or null when it is not a sound one. */
function namesInZip(bytes: Buffer): string[] | null {
  // The list is at the end, before a comment of up to 65,535 characters.
  const end = bytes.lastIndexOf("PK\x05\x06", undefined, "latin1");
  if (end < 0 || end + 22 > bytes.length) return null;
  const total = bytes.readUInt16LE(end + 10);
  let at = bytes.readUInt32LE(end + 16);
  const names: string[] = [];
  for (let n = 0; n < total; n++) {
    if (at + 46 > end || bytes.readUInt32LE(at) !== 0x02014b50) return null;
    const length = bytes.readUInt16LE(at + 28);
    names.push(bytes.toString("utf8", at + 46, at + 46 + length));
    at +=
      46 + length + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32);
  }
  return names;
}

function kindOf(bytes: Buffer): keyof typeof kinds | null {
  if (bytes.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  if (bytes.subarray(0, 4).toString("latin1") !== "PK\x03\x04") return null;
  const names = namesInZip(bytes)?.map((name) => name.toLowerCase());
  if (!names?.includes("[content_types].xml")) return null;
  if (!names.includes("word/document.xml")) return null;
  // A small program inside the document. A CV needs none.
  return names.some((name) => name.endsWith("vbaproject.bin")) ? null : "docx";
}

/** Safe to show and to save under. The ending always matches the content. */
function cleanName(name: string, ending: string) {
  const last = oneLine(name).split(/[/\\]/).at(-1)!;
  const stem = last
    .replace(/\.[^.]*$/, "")
    // Hidden signs can make a name read backwards.
    .replace(/[\p{Cf}<>:"|?*]/gu, "")
    .trim();
  return ([...stem].slice(0, 80).join("") || "CV") + ending;
}

export async function checkFile(
  file: FormDataEntryValue | null,
): Promise<{ file: CheckedFile } | { problem: string }> {
  if (!(file instanceof File) || (file.size === 0 && !file.name))
    return { problem: "Choose your CV." };
  if (file.size > LARGEST_FILE)
    return { problem: `Choose a file of ${LARGEST_MB} MB or less.` };
  const bytes = Buffer.from(await file.arrayBuffer());
  const kind = kindOf(bytes);
  if (!kind)
    return { problem: "Send your CV as a PDF or a Word file (.docx)." };
  const { ending, type } = kinds[kind];
  return { file: { name: cleanName(file.name, ending), type, bytes } };
}
