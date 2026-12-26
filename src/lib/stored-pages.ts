import "server-only";
import { setTimeout as wait } from "node:timers/promises";
import { revalidatePath } from "next/cache";
import { after } from "next/server";

/** Longer than making a page can take: no query may run for over 5 seconds. */
const SLOWEST_PAGE = 8_000;

/**
 * Throws stored pages away twice: now, and a little later. A page that was
 * being made during the change can hold the old facts, and would be stored
 * just after the first time.
 */
export function refresh(pages: () => void) {
  pages();
  after(async () => {
    await wait(SLOWEST_PAGE);
    pages();
  });
}

export const refreshPublicPages = (parts: {
  jobSlug: string;
  companySlug: string | null;
}) =>
  refresh(() => {
    revalidatePath(`/jobs/${parts.jobSlug}`);
    if (parts.companySlug) revalidatePath(`/companies/${parts.companySlug}`);
  });
