/** The company's own words for the emails that go with each step. */
import { and, eq } from "drizzle-orm";
import {
  EMAILED,
  usualWords,
  type EmailedStep,
} from "@/applications/templates";
import type { Database } from "@/db/client";
import { templates } from "@/db/schema";
import { insist, type Member } from "./roles";

export async function getTemplates(db: Database, member: Member) {
  insist(member, "move applicants");
  const own = await db
    .select()
    .from(templates)
    .where(eq(templates.companyId, member.companyId));
  return Object.fromEntries(
    EMAILED.map((step) => [
      step,
      own.find((row) => row.step === step)?.body ?? usualWords[step],
    ]),
  ) as Record<EmailedStep, string>;
}

/** Empty words, or the usual ones, bring the usual ones back. */
export async function saveTemplate(
  db: Database,
  member: Member,
  step: EmailedStep,
  body: string,
) {
  insist(member, "move applicants");
  const { companyId } = member;
  if (!body || body === usualWords[step])
    await db
      .delete(templates)
      .where(and(eq(templates.companyId, companyId), eq(templates.step, step)));
  else
    await db
      .insert(templates)
      .values({ companyId, step, body })
      .onConflictDoUpdate({
        target: [templates.companyId, templates.step],
        set: { body },
      });
}
