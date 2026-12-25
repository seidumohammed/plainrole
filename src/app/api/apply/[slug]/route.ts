import { apply } from "@/applications/apply";
import { checkFile } from "@/applications/check-file";
import { wakeFileWorker } from "@/applications/files";
import { readApplication } from "@/applications/form";
import { receive } from "@/applications/receive";
import { findStore } from "@/applications/store";
import { getDb } from "@/db";
import { discreetly } from "@/db/errors";
import { wakeWorker } from "@/email/worker";
import { applicationsAreOpen } from "@/lib/settings";

const problems = {
  closed: "This job has closed, so it takes no more applications.",
  "questions changed":
    "The company changed its questions while you were writing. Copy what you want to keep, then load this page again.",
  "too many":
    "Too many emails were sent to this address in the last hour. Try again later.",
};

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/apply/[slug]">,
) {
  const store = findStore();
  if (!applicationsAreOpen() || !store)
    return new Response("Not found", { status: 404 });
  const { slug } = await params;
  return receive(request, async (form) => {
    const { values, errors } = readApplication(form);
    const checked = await checkFile(form.get("cv"));
    if ("problem" in checked) errors.cv = checked.problem;
    if (Object.keys(errors).length > 0 || "problem" in checked)
      return { errors };
    const result = await discreetly(
      apply(getDb(), store, slug, values, checked.file),
    );
    wakeFileWorker();
    if (result !== "sent") return { errors: {}, message: problems[result] };
    wakeWorker();
    return { errors: {}, done: true };
  });
}
