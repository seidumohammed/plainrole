"use server";

import { redirect } from "next/navigation";
import { confirmApplication } from "@/applications/apply";
import { wakeFileWorker } from "@/applications/files";
import { readLink } from "@/applications/links";
import { getDb } from "@/db";
import { discreetly } from "@/db/errors";
import { wakeWorker } from "@/email/worker";
import { areaIsOpen } from "@/lib/settings";

export async function confirmAction(code: string) {
  const address = `/application/${encodeURIComponent(code)}`;
  const id = areaIsOpen() ? readLink(String(code)) : null;
  // The page explains what is wrong with the link.
  if (!id) redirect(address);
  const result = await discreetly(confirmApplication(getDb(), id));
  wakeFileWorker();
  wakeWorker();
  redirect(result === "already applied" ? `${address}?again=1` : address);
}
