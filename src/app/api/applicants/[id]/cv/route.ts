import { findStore } from "@/applications/store";
import { openCv } from "@/company/applicants";
import { currentMember } from "@/company/session";
import { getDb } from "@/db";
import { areaIsOpen } from "@/lib/settings";

const missing = () => new Response("Not found", { status: 404 });

/**
 * A company opens a CV. The file goes through this server, so there is no
 * link that could be passed on. It is a POST because opening is recorded, and
 * browsers and mail scanners open plain links by themselves.
 */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/applicants/[id]/cv">,
) {
  const store = findStore();
  if (!areaIsOpen() || !store) return missing();
  const from = request.headers.get("sec-fetch-site");
  if (from && from !== "same-origin") return missing();
  const member = await currentMember();
  const file =
    member && (await openCv(getDb(), store, member, (await params).id));
  if (!file || file === "missing") return missing();
  if (file === "unavailable")
    return new Response("The CV could not be fetched. Go back and try again.", {
      status: 503,
    });
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.type,
      // Always saved, never shown inside our site, where it could act as us.
      "Content-Disposition": `attachment; filename="CV"; filename*=UTF-8''${encodeURIComponent(
        file.name,
      ).replace(/['()*]/g, (sign) => `%${sign.charCodeAt(0).toString(16)}`)}`,
      "Content-Security-Policy": "sandbox; default-src 'none'",
      "Cache-Control": "private, no-store",
    },
  });
}
