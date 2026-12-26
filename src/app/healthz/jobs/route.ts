import { getDb } from "@/db";
import { discreetly } from "@/db/errors";
import { outsideSources } from "@/lib/settings";
import { staleSources } from "@/sources/refresh";

export const dynamic = "force-dynamic";

/**
 * Says whether the jobs of the other platforms were read in the last day. The
 * daily visit in .github/workflows/daily-jobs.yml waits here for "ok". That
 * visit is also what wakes the server, so that it reads them.
 */
export async function GET() {
  const stale = await discreetly(staleSources(getDb(), outsideSources()));
  return new Response(stale.length ? `waiting for ${stale.join(", ")}` : "ok", {
    status: stale.length ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
