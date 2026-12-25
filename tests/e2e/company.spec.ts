import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test as base,
  type Browser,
  type Page,
} from "@playwright/test";

type Open = (name: string) => Promise<Page>;

/** Each person has their own browser window and their own address. */
const test = base.extend<{ open: Open }>({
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

const password = "correct horse battery";
const mark = () => Math.random().toString(36).slice(2, 8);
const inTenDays = () =>
  new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);

async function account(page: Page, name: string, email: string | null) {
  await page.getByLabel("Your name").fill(name);
  if (email) await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
}

async function company(page: Page) {
  const id = mark();
  const name = `Larkmoor ${id}`;
  await page.goto("/register");
  await account(page, "Olive Owner", `olive-${id}@example.com`);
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
  return { id, name, slug: `larkmoor-${id}` };
}

async function fillJob(page: Page, title: string) {
  await page.goto("/company/jobs/new");
  await page.getByLabel("Job title").fill(title);
  await page.getByLabel("Summary").fill("Pay people correctly and on time.");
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

const publish = async (page: Page, title: string) => {
  await fillJob(page, title);
  await page.getByRole("button", { name: "Save and publish" }).click();
  await expect(page.getByRole("status")).toContainText("up to date");
  const link = page.getByRole("link", { name: "See the public page" });
  return (await link.getAttribute("href"))!;
};

const accessible = async (page: Page) =>
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

test("a job goes from draft to public to closed", async ({ open }) => {
  const page = await open("owner");
  const visitor = await open("visitor");
  const { name, slug } = await company(page);
  expect((await visitor.goto(`/companies/${slug}`))?.status()).toBe(404);

  // A draft needs only a title. Publishing says exactly what is missing.
  await page.getByRole("link", { name: "Write a job" }).click();
  await page.getByLabel("Job title").fill("Payroll Lead");
  // A first job starts with the time zone of the person writing it.
  await expect(page.getByLabel("Time zone")).toHaveValue("Africa/Accra");
  await page.getByRole("button", { name: "Save and publish" }).click();
  await expect(page.locator(".problem")).toContainText("Enter the lowest pay.");
  await expect(page.getByLabel("Job title")).toHaveValue("Payroll Lead");
  await accessible(page);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("status")).toContainText("Draft saved");

  const address = await publish(page, "Payroll Accountant");
  await visitor.goto(address);
  await expect(visitor.locator("dl.facts")).toContainText("£38,000 to £44,000");
  await visitor.goto(`/companies/${slug}`);
  await expect(visitor.getByRole("article")).toHaveCount(1);
  await visitor.goto(`/jobs?q=${name.split(" ")[1]}`);
  await expect(visitor.getByRole("status")).toHaveText("1 job");

  // The visitor's pages are stored now. An edit must replace them at once.
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await expect(page.getByLabel("Lowest pay")).toHaveValue("38000");
  await page.getByLabel("Lowest pay").fill("40000");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status")).toContainText("up to date");
  await visitor.goto(address);
  await expect(visitor.locator("dl.facts")).toContainText("£40,000 to £44,000");

  await page.getByText("Close this job").click();
  await page.getByRole("button", { name: "Close it now" }).click();
  await expect(page.getByRole("status")).toContainText("closed");
  await expect(page.getByRole("link", { name: "Edit" })).toHaveCount(0);
  await visitor.goto(address);
  await expect(visitor.getByText("This job has closed.")).toBeVisible();
  await visitor.goto(`/companies/${slug}`);
  await expect(visitor.getByRole("article")).toHaveCount(0);
  await accessible(page);

  await page.getByRole("button", { name: "Copy as a new draft" }).click();
  await expect(page.getByLabel("Job title")).toHaveValue("Payroll Accountant");
  await expect(page.getByLabel("Last day to apply")).toHaveValue("");
});

test("an old form keeps its text and does not overwrite", async ({ open }) => {
  const page = await open("owner");
  await company(page);
  await publish(page, "Clerk");
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await expect(page.getByLabel("Job title")).toHaveValue("Clerk");
  const other = await page.context().newPage();
  await other.goto(page.url());
  await other.getByLabel("Job title").fill("Senior Clerk");
  await other.getByRole("button", { name: "Save changes" }).click();
  await expect(other.getByRole("status")).toContainText("up to date");
  await page.getByLabel("Job title").fill("Junior Clerk");
  await page.getByLabel("Hours").selectOption("part_time");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status")).toContainText("Somebody else saved");
  await expect(page.getByLabel("Job title")).toHaveValue("Junior Clerk");
  await expect(page.getByLabel("Hours")).toHaveValue("part_time");
});

test("a hiring manager joins, sees one job, and is removed", async ({
  open,
}) => {
  const owner = await open("owner");
  const { id, name } = await company(owner);
  await publish(owner, "Baker");
  const baker = new URL(owner.url()).pathname;
  await publish(owner, "Waiter");
  const waiter = new URL(owner.url()).pathname;

  await owner.getByRole("link", { name: "Team" }).click();
  await owner.getByLabel("Their work email").fill(`max-${id}@example.com`);
  await owner
    .getByLabel("Role", { exact: true })
    .selectOption("hiring_manager");
  await owner.getByRole("button", { name: "Make invitation link" }).click();
  const link = await owner.getByLabel("Invitation link").inputValue();
  await accessible(owner);

  const manager = await open("manager");
  await manager.goto(new URL(link).pathname);
  await expect(manager.getByRole("heading", { level: 1 })).toHaveText(
    `Join ${name}`,
  );
  await manager.getByRole("link", { name: "Create an account" }).click();
  await account(manager, "Max Manager", null);
  await manager.getByRole("button", { name: `Join ${name}` }).click();
  await expect(manager.getByText("No jobs yet.")).toBeVisible();

  await owner.goto(baker);
  await owner.getByLabel("Max Manager").check();
  await owner.getByRole("button", { name: "Save hiring managers" }).click();
  await expect(owner.getByRole("status")).toContainText("saved");
  await manager.goto("/company");
  await expect(manager.locator(".own-jobs li")).toHaveCount(1);
  await manager.getByRole("link", { name: "Baker" }).click();
  await expect(manager.getByRole("heading", { level: 1 })).toHaveText("Baker");
  await expect(manager.getByRole("button", { name: "Copy" })).toHaveCount(0);
  for (const hidden of [
    waiter,
    `${baker}/edit`,
    "/company/jobs/new",
    "/company/details",
  ]) {
    await manager.goto(hidden);
    await expect(manager.getByRole("heading", { level: 1 })).toHaveText(
      "We could not find that page",
    );
  }

  await owner.goto("/company/team");
  const row = owner.getByRole("listitem").filter({ hasText: "Max Manager" });
  await row.getByText("Remove", { exact: false }).first().click();
  await row.getByRole("button", { name: "Remove and sign out" }).click();
  await expect(row).toHaveCount(0);
  await manager.goto(baker);
  await expect(manager).toHaveURL("/sign-in");
});

test("one company cannot open the jobs of another", async ({ open }) => {
  const first = await open("first");
  await company(first);
  await publish(first, "Baker");
  const address = new URL(first.url()).pathname;
  const second = await open("second");
  await company(second);
  for (const path of [address, `${address}/edit`]) {
    await second.goto(path);
    await expect(second.getByRole("heading", { level: 1 })).toHaveText(
      "We could not find that page",
    );
    await expect(second.locator("body")).not.toContainText("Baker");
  }
});

test("private pages need sign-in and are never stored", async ({ open }) => {
  const page = await open("visitor");
  for (const path of [
    "/company",
    "/company/team",
    "/company/details",
    "/company/jobs/new",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL("/sign-in");
  }
  await company(page);
  const answer = await page.goto("/company");
  expect(answer?.headers()["cache-control"]).toContain("no-store");
  const [cookie] = await page.context().cookies();
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/employers");
  // The old cookie must be useless, not only gone from the browser.
  await page.context().addCookies([cookie!]);
  await page.goto("/company");
  await expect(page).toHaveURL("/sign-in");
});

test("sign-in gives nothing away and slows down guessing", async ({ open }) => {
  const page = await open("visitor");
  await page.goto("/sign-in");
  await accessible(page);
  await page.getByLabel("Work email").fill(`nobody-${mark()}@example.com`);
  await page.getByLabel("Password").fill("wrong wrong wrong");
  const button = page.getByRole("button", { name: "Sign in" });
  for (let tries = 1; tries <= 5; tries++) {
    const answered = page.waitForResponse(/sign-in\/email/);
    await button.click();
    expect((await answered).status()).toBe(401);
    await expect(button).toBeEnabled();
  }
  await expect(page.locator("form [role=alert]")).toHaveText(
    "Invalid email or password",
  );
  await button.click();
  await expect(page.locator("form [role=alert]")).toContainText(
    "Too many tries",
  );
});

test("another site cannot use a signed-in person's cookie", async ({
  open,
}) => {
  const page = await open("owner");
  await company(page);
  const answer = await page.request.post("/api/auth/sign-out", {
    headers: { origin: "https://elsewhere.example" },
    data: {},
  });
  expect(answer.status()).toBe(403);
  await page.goto("/company");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Jobs");
});
