import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test as base,
  type Browser,
  type Page,
} from "@playwright/test";
import { eq, sql } from "drizzle-orm";
import { connect } from "../../src/db/client";
import { companies } from "../../src/db/schema";
import { databaseUrl, MAIL } from "../databases";

type Open = (name: string) => Promise<Page>;

/** Each person has their own browser window and their own address. */
export const test = base.extend<{ open: Open }>({
  open: async ({ browser }: { browser: Browser }, provide, info) => {
    const { isMobile, hasTouch, viewport, userAgent, deviceScaleFactor } =
      info.project.use;
    const pages: Page[] = [];
    await provide(async () => {
      const part = () => 1 + Math.floor(Math.random() * 250);
      const context = await browser.newContext({
        baseURL: info.project.use.baseURL,
        isMobile,
        hasTouch,
        viewport,
        userAgent,
        deviceScaleFactor,
        timezoneId: "Africa/Accra",
        extraHTTPHeaders: {
          "x-forwarded-for": `10.${part()}.${part()}.${part()}`,
        },
      });
      const page = await context.newPage();
      pages.push(page);
      return page;
    });
    for (const page of pages) await page.context().close();
  },
});

export const password = "correct horse battery";
export const mark = () => Math.random().toString(36).slice(2, 8);
export async function register(page: Page, name: string, email: string | null) {
  await page.getByLabel("Your name").fill(name);
  if (email) await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
}

export async function confirm(page: Page, word = password) {
  await page.getByLabel("Password").fill(word);
  await page.getByRole("button", { name: "Confirm and sign in" }).click();
}

const inbox = async (email: string, subject: string) => {
  const files = await readdir(MAIL).catch(() => []);
  const all = await Promise.all(
    files
      .filter((file) => file.endsWith(".json"))
      // A file may be caught half written. The next look will find it whole.
      .map((file) =>
        readFile(join(MAIL, file), "utf8")
          .then(JSON.parse)
          .catch(() => null),
      ),
  );
  return all.filter(
    (one) => one?.to === email && one.subject.startsWith(subject),
  );
};

/** Waits for the only email of this kind, and returns the link in it. */
export async function mailed(email: string, subject: string): Promise<string> {
  let found: { text: string }[] = [];
  await expect
    .poll(async () => (found = await inbox(email, subject)).length)
    .toBe(1);
  return found[0]!.text.match(/https?:\S+/)![0];
}

/** As an administrator would, but without the pages. */
async function approve(slug: string) {
  const { db, pool } = connect(databaseUrl("plainrole_e2e"), 1);
  await db
    .update(companies)
    .set({ standing: "approved", approvedAt: sql`now()` })
    .where(eq(companies.slug, slug));
  await pool.end();
}

export async function company(page: Page, { approved = true } = {}) {
  const id = mark();
  const name = `Larkmoor ${id}`;
  await page.goto("/register");
  const email = `olive-${id}@example.com`;
  await register(page, "Olive Owner", email);
  await expect(page.getByText("Check your email.")).toBeVisible();
  await page.goto(await mailed(email, "Confirm"));
  await confirm(page);
  await expect(page).toHaveURL("/company/start");
  await page.getByLabel("Company name").fill(name);
  await page.getByLabel("Industry").fill("Accounting");
  await page.getByLabel("What you do").fill("Books kept in order");
  await page.getByLabel("About the company").fill("We keep books.");
  await page.getByLabel("Team size").fill("40 people");
  await page.getByLabel("City of the main office").fill("Leeds");
  await page.getByLabel("Country").selectOption("GB");
  await page.getByRole("button", { name: "Add company" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Jobs");
  if (approved) await approve(`larkmoor-${id}`);
  return { id, name, email, slug: `larkmoor-${id}` };
}

const inTenDays = () =>
  new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);

export async function fillJob(page: Page, title: string) {
  await page.goto("/company/jobs/new");
  await page.getByLabel("Job title").fill(title);
  await page.getByLabel("Summary").fill("Pay people correctly and on time.");
  await page.getByLabel("Kind of work").selectOption("accounting");
  await page.getByLabel("Lowest pay").fill("38,000");
  await page.getByLabel("Highest pay").fill("44000");
  await page.getByLabel("Paid for").selectOption("year");
  await page.getByLabel("Where the work happens").selectOption("on_site");
  await page.getByLabel("Hours").selectOption("full_time");
  await page.getByLabel("City").fill("Leeds");
  await page.getByLabel("Country").selectOption("GB");
  await page.getByLabel("Last day to apply").fill(inTenDays());
  await page.getByLabel("What they will do").fill("Run the payroll");
  await page.getByLabel("What they need").fill("Care with numbers");
  await page.getByLabel("How you decide").fill("A call\nAn interview");
}

export async function accessible(page: Page) {
  // The title is swapped while a page refreshes itself, so let that finish.
  await expect(page).toHaveTitle(/./);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
}
