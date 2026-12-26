/**
 * The "Unsubscribe" button of a mail program posts here. The signed code is
 * the proof, so there is no sign-in and nothing else to check.
 */
import { stopAlert } from "@/alerts/alerts";
import { readAlertLink } from "@/alerts/links";
import { getDb } from "@/db";

export async function POST(
  _: Request,
  { params }: RouteContext<"/api/alerts/[code]">,
) {
  const id = readAlertLink(decodeURIComponent((await params).code));
  if (!id) return new Response("Not found", { status: 404 });
  await stopAlert(getDb(), id);
  return new Response("Stopped", { status: 200 });
}
