/** Asks whether a file is harmful. */
import { siteIsLive } from "@/lib/settings";

/** Throws when there is no clear answer, so the file waits for another try. */
export type Scan = (bytes: Buffer) => Promise<"clean" | "harmful">;

// Together with fetching the file, this must fit in the worker's lease.
const SLOWEST = 60_000;

/** Scanii keeps the result, but deletes the file as soon as it is scanned. */
export function scanii(address: string, key: string, secret: string): Scan {
  const login = Buffer.from(`${key}:${secret}`).toString("base64");
  return async (bytes) => {
    const form = new FormData();
    // The real name often holds the name of a person, so it is not sent.
    form.append("file", new Blob([new Uint8Array(bytes)]), "cv");
    const answer = await fetch(`${address}/v2.2/files`, {
      method: "POST",
      headers: { Authorization: `Basic ${login}` },
      body: form,
      signal: AbortSignal.timeout(SLOWEST),
      redirect: "error",
    });
    if (answer.status !== 201) {
      await answer.body?.cancel();
      throw new Error(`The scanner answered ${answer.status}`);
    }
    const { findings, error } = await answer.json();
    // Never take a strange answer to mean "clean".
    if (error || !Array.isArray(findings))
      throw new Error("The scanner gave an answer without a result");
    return findings.length === 0 ? "clean" : "harmful";
  };
}

/** The harmless text that every virus scanner agrees to treat as a virus. */
const TEST_VIRUS = "EICAR-STANDARD-ANTIVIRUS-TEST-FILE";

/** For development and tests. It finds the test virus and nothing else. */
export const standIn: Scan = async (bytes) =>
  bytes.includes(TEST_VIRUS) ? "harmful" : "clean";

/** Null when no scanner is set up. The stand-in never runs on a live site. */
export function findScan(): Scan | null {
  const { SCANII_ADDRESS, SCANII_KEY, SCANII_SECRET, SCANNER } = process.env;
  if (SCANII_ADDRESS && SCANII_KEY && SCANII_SECRET)
    return scanii(SCANII_ADDRESS, SCANII_KEY, SCANII_SECRET);
  return SCANNER === "stand-in" && !siteIsLive() ? standIn : null;
}
