import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const job = "/jobs/payroll-accountant-fennimore-dray";
const company = "/companies/fennimore-dray";

test("a visitor can go from the home page to a job and its company", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: /See all 115 jobs/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Jobs");
  const first = page.getByRole("article").first();
  const title = await first.getByRole("heading").innerText();
  await first.getByRole("link").first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(page.locator("dl.facts dt")).toHaveText([
    "Pay",
    "Place",
    "Hours",
    "Closes",
  ]);
  await page.locator(".job-company a").click();
  await expect(page).toHaveURL(/\/companies\//);
});

test("the search page can be shared and gives the same results", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Job title, skill or company").fill("acountant");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL("/jobs?q=acountant");
  const status = page.getByRole("status");
  await expect(status).toContainText("Showing results for accountant");
  await page.goto("/jobs?q=accountant&place=GB&level=senior");
  await expect(page.getByLabel("Place")).toHaveValue("GB");
  await expect(page.getByRole("article")).not.toHaveCount(0);
  await expect(page).toHaveTitle(/Jobs for "accountant" in United Kingdom/);
});

test("filters change the results, and Back undoes them", async ({
  page,
  isMobile,
}) => {
  await page.goto("/jobs");
  const status = page.getByRole("status");
  await expect(status).toHaveText("115 jobs");
  if (isMobile)
    await page.getByRole("button", { name: "Show filters" }).click();
  const box = page.getByRole("checkbox", { name: /Part time/ });
  const promised = (
    await page.locator("label", { has: box }).innerText()
  ).match(/\d+/)![0];
  await box.focus();
  await page.keyboard.press("Space");
  await expect(status).toHaveText(`${promised} jobs`);
  await expect(page).toHaveURL("/jobs?hours=part_time");
  await expect(box).toBeChecked();
  await expect(box).toBeFocused();
  await page.goBack();
  await expect(status).toHaveText("115 jobs");
  await expect(box).not.toBeChecked();
});

test("a kind of work can be narrowed down, with the kind of place", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Technology", exact: true }).click();
  await expect(page).toHaveURL("/jobs?category=technology");
  const status = page.getByRole("status");
  await expect(status).toHaveText(/^[1-9]\d* jobs$/);
  if (isMobile)
    await page.getByRole("button", { name: "Show filters" }).click();
  await page.getByRole("checkbox", { name: /Web and front end/ }).check();
  await expect(page).toHaveURL("/jobs?category=technology&kind=web");
  await page.getByLabel("Category").selectOption("design");
  await expect(page).toHaveURL("/jobs?category=design");
  await page.getByLabel("Category").selectOption("");
  await page.getByRole("checkbox", { name: /Remote, worldwide/ }).check();
  await expect(page).toHaveURL("/jobs?work=remote_worldwide");
  await expect(page.locator("dl.facts").first()).toContainText(
    "Remote, worldwide",
  );
  await page.goto("/jobs?place=GH&work=remote&category=design");
  await expect(status).toHaveText("1 job");
  await expect(page.getByRole("article")).toContainText(
    "Tarn & Fell, from Himalayas",
  );
});

test("a job from another site names it, and leads there to apply", async ({
  page,
}) => {
  await page.goto("/jobs?q=tarn");
  await page.getByRole("link", { name: "Product Designer" }).click();
  await expect(page.locator("dl.facts")).toContainText("Remote, in Ghana");
  await expect(
    page.getByRole("link", { name: "Apply on Himalayas" }),
  ).toHaveAttribute(
    "href",
    "https://himalayas.app/companies/tarn/jobs/one?utm_source=api",
  );
  await expect(
    page.locator("#main").getByRole("link", { name: "Himalayas", exact: true }),
  ).toHaveAttribute(
    "href",
    "https://himalayas.app/companies/tarn/jobs/one?utm_source=api",
  );
  // The source does not allow its jobs in search engines' job lists.
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(
    0,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  // Our own form must not take applications for somebody else's job.
  const own = page.url();
  await page.goto(`${own}/apply`);
  await expect(page).toHaveURL(own);
});

test("pay needs a currency first", async ({ page, isMobile }) => {
  await page.goto("/jobs");
  if (isMobile)
    await page.getByRole("button", { name: "Show filters" }).click();
  await expect(page.getByLabel(/At least/)).toHaveCount(0);
  await page.getByLabel("Currency").selectOption("GBP-year");
  await page.getByLabel(/At least/).fill("60000");
  await page.getByLabel(/At least/).press("Enter");
  await expect(page).toHaveURL("/jobs?pay=GBP-year&from=60000");
  await expect(page.getByRole("article").first()).toContainText("£");
});

test("an empty search offers a way out that works", async ({ page }) => {
  await page.goto("/jobs?q=chef&level=senior&place=GB");
  await expect(page.getByRole("status")).toHaveText("0 jobs");
  const way = page.getByRole("listitem").filter({ hasText: "to see" }).first();
  const promised = (await way.innerText()).match(/(\d+ jobs?)$/)![1]!;
  await way.getByRole("link").click();
  await expect(page.getByRole("status")).toContainText(promised);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("the search form still works", async ({ page }) => {
    await page.goto("/jobs");
    await page.getByLabel("Job title, skill or company").fill("chef");
    await page.getByRole("checkbox", { name: /Part time/ }).check();
    await page.getByRole("button", { name: "Show results" }).click();
    await expect(page.getByRole("status")).toHaveText(/^[1-9]\d* jobs?$/);
    await expect(page.getByRole("article").first()).toContainText("Part time");
  });
});

test("the list has pages, and refuses pages that do not exist", async ({
  page,
}) => {
  await page.goto("/jobs");
  await expect(page.getByRole("article")).toHaveCount(20);
  await page.getByRole("link", { name: "Next page" }).click();
  await expect(page.getByText("Page 2 of 6")).toBeVisible();
  await page.goto("/jobs?page=6");
  await expect(page.getByRole("article")).toHaveCount(15);
  await expect(page.getByRole("link", { name: "Next page" })).toHaveCount(0);
  for (const wrong of ["7", "0", "abc"])
    expect((await page.goto(`/jobs?page=${wrong}`))?.status()).toBe(404);
});

test("a closed job says so, and a draft cannot be seen", async ({
  page,
  request,
}) => {
  await page.goto("/jobs/operations-manager-corvane");
  const closed = page.getByText("This job has closed.");
  await expect(closed).toBeVisible();
  expect((await request.get("/jobs/senior-designer-marlpit")).status()).toBe(
    404,
  );
  expect((await request.get("/jobs/nothing-here")).status()).toBe(404);
  expect((await request.get("/companies/nothing-here")).status()).toBe(404);
});

test("a stored job page notices that the job has closed since", async ({
  page,
}) => {
  await page.goto(job);
  await expect(page.getByText("Open until midnight")).toBeVisible();
  await page.clock.setFixedTime(new Date(Date.now() + 90 * 86_400_000));
  await page.goto(job);
  await expect(page.getByText("This job has closed.")).toBeVisible();
  await expect(page.getByText("Open until midnight")).toHaveCount(0);
  await page.goto(company);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
});

test("job and company pages are stored after the first visit", async ({
  request,
}) => {
  for (const path of [job, company]) {
    await request.get(path);
    await expect
      .poll(async () => (await request.get(path)).headers()["x-nextjs-cache"])
      .toBe("HIT");
  }
});

test("search engines are asked to stay away from every page", async ({
  request,
}) => {
  for (const path of ["/", "/jobs", job, "/companies", company, "/missing"]) {
    const answer = await request.get(path);
    expect(answer.headers()["x-robots-tag"], path).toContain("noindex");
    expect(answer.headers()["content-security-policy"], path).toBeTruthy();
  }
});

const searches = ["/jobs?q=chef&hours=part_time", "/jobs?q=xqzzt&place=GB"];
for (const path of [
  "/",
  "/jobs",
  ...searches,
  job,
  "/companies",
  company,
  "/missing",
]) {
  test(`${path} has no accessibility faults or sideways scrolling`, async ({
    page,
  }) => {
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("console", (message) => {
      // The browser reports the missing page itself. That one is expected.
      if (message.type() === "error" && !message.text().includes("404"))
        problems.push(message.text());
    });
    await page.goto(path);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    const spare = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(spare).toBeLessThanOrEqual(0);
    expect(problems).toEqual([]);
  });
}

test("the keyboard can skip to the content and open a job", async ({
  page,
}) => {
  await page.goto("/jobs");
  await page.keyboard.press("Tab");
  await expect(page.getByText("Skip to content")).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Job title, skill or company")).toBeFocused();
  await page.keyboard.type("head chef");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/jobs?q=head+chef");
  await page.getByRole("article").first().getByRole("link").first().focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/jobs\/.+/);
});
