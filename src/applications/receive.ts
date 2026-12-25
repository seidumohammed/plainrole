/** Takes an upload from a stranger without letting it use up the server. */
import "server-only";
import { LARGEST_FILE } from "./limits";

// The CV and the answers. Reading stops here, whatever the sender claims.
const MOST_BYTES = LARGEST_FILE + 200_000;

// Hanging up in the middle of an upload can lose the answer that says why. So
// the rest of a file that is too large is read and thrown away, up to here.
const MOST_THROWN_AWAY = 25 * 1024 * 1024;

/** Each upload is held in memory while it is checked. */
const AT_ONCE = 4;

// Many people can share one address, such as a phone network or a library.
const MOST_IN_AN_HOUR = 40;
const HOUR = 3_600_000;

const visitors = new Map<string, { total: number; until: number }>();
let busy = 0;

function visitorAddress(headers: Headers) {
  const name = process.env.VISITOR_ADDRESS_HEADER ?? "x-forwarded-for";
  const address = (headers.get(name) ?? "").split(",")[0]!.trim();
  // One home usually has a whole block of the new, long addresses.
  return address.includes(":")
    ? address.split(":").slice(0, 4).join(":")
    : address;
}

function tooMany(headers: Headers) {
  const now = Date.now();
  if (visitors.size > 10_000)
    for (const [key, { until }] of visitors)
      if (until <= now) visitors.delete(key);
  const key = visitorAddress(headers);
  const found = visitors.get(key);
  if (!found || found.until <= now) {
    visitors.set(key, { total: 1, until: now + HOUR });
    return false;
  }
  found.total += 1;
  return found.total > MOST_IN_AN_HOUR;
}

async function readUpTo(request: Request, most: number) {
  let parts: Uint8Array<ArrayBuffer>[] = [];
  let total = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total <= most) parts.push(value);
    else parts = [];
    if (total > MOST_THROWN_AWAY) {
      await reader.cancel();
      break;
    }
  }
  return total > most ? null : new Blob(parts);
}

export type Reply = {
  errors: Record<string, string>;
  message?: string;
  done?: boolean;
};

const say = (message: string, status: number) =>
  Response.json({ errors: {}, message } satisfies Reply, {
    status,
    // Part of the upload may be unread, so this connection is finished.
    // Without this, the visitor's next try could be sent down it and fail.
    headers: { Connection: "close" },
  });

/** Reads the form and hands it on. `work` returns what to tell the visitor. */
export async function receive(
  request: Request,
  work: (form: FormData) => Promise<Reply>,
): Promise<Response> {
  // Browsers say where a form was sent from. Only our own pages may send this.
  const from = request.headers.get("sec-fetch-site");
  if (from && from !== "same-origin")
    return say("Please use the form on our own page.", 403);
  if (tooMany(request.headers))
    return say(
      "Too many files were sent from your connection. Try again in an hour.",
      429,
    );
  if (busy >= AT_ONCE)
    return say(
      "Many people are applying right now. Wait a few seconds, then try again.",
      503,
    );
  busy += 1;
  try {
    const body = await readUpTo(request, MOST_BYTES);
    if (!body) return say("That file is too large. The limit is 5 MB.", 413);
    const type = request.headers.get("content-type") ?? "";
    const form = await new Response(body, { headers: { "Content-Type": type } })
      .formData()
      .catch(() => null);
    if (!form)
      return say("The form did not arrive whole. Please try again.", 400);
    return Response.json(await work(form));
  } finally {
    busy -= 1;
  }
}
