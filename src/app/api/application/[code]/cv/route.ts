import { replaceCv } from "@/applications/apply";
import { checkFile } from "@/applications/check-file";
import { wakeFileWorker } from "@/applications/files";
import { readLink } from "@/applications/links";
import { receive, type Reply } from "@/applications/receive";
import { findStore } from "@/applications/store";
import { getDb } from "@/db";
import { discreetly } from "@/db/errors";
import { applicationsAreOpen } from "@/lib/settings";

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/application/[code]/cv">,
) {
  const store = findStore();
  const id = applicationsAreOpen() && readLink((await params).code);
  if (!store || !id) return new Response("Not found", { status: 404 });
  return receive(request, async (form): Promise<Reply> => {
    const checked = await checkFile(form.get("cv"));
    if ("problem" in checked) return { errors: { cv: checked.problem } };
    const taken = await discreetly(replaceCv(getDb(), store, id, checked.file));
    wakeFileWorker();
    return taken
      ? { errors: {}, done: true }
      : { errors: {}, message: "This application already has a CV." };
  });
}
