import { expect, type Page } from "@playwright/test";
import { accessible, company, mailed, register, test } from "./people";

const inTenDays = () =>
  new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);

async function fillJob(page: Page, title: string) {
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

const publish = async (page: Page, title: string) => {
  await fillJob(page, title);
  await page.getByRole("button", { name: "Save and publish" }).click();
  await expect(page.getByRole("status")).toContainText("up to date");
  const link = page.getByRole("link", { name: "See the public page" });
  return (await link.getAttribute("href"))!;
};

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
  // Usually at once. A page that was being made at that moment may show the
  // old list for a few seconds, but never longer.
  await expect(async () => {
    await visitor.goto(`/companies/${slug}`);
    await expect(visitor.getByRole("article")).toHaveCount(0, { timeout: 500 });
  }).toPass({ timeout: 15_000 });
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
  await owner.getByRole("button", { name: "Send invitation" }).click();
  await expect(owner.getByRole("status")).toContainText("on its way");
  const link = await mailed(`max-${id}@example.com`, "Join");
  await accessible(owner);

  const manager = await open("manager");
  await manager.goto(link);
  await expect(manager.getByRole("heading", { level: 1 })).toHaveText(
    `Join ${name}`,
  );
  await manager.getByRole("link", { name: "Create an account" }).click();
  // The emailed link already shows that the address is theirs.
  await register(manager, "Max Manager", null);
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
