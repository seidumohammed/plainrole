import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { pdf, testVirus, word } from "../files";
import { accessible, mailed, mark, test } from "./people";

const job = "/jobs/payroll-accountant-fennimore-dray";

const cv = (buffer: Buffer = pdf, name = "cv.pdf") => ({
  name,
  mimeType: "application/octet-stream",
  buffer,
});
async function fill(page: Page, email: string, file = cv()) {
  await page.goto(`${job}/apply`);
  await page.getByLabel("Your name").fill("Ama Example");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Your CV").setInputFiles(file);
}
const send = (page: Page) =>
  page.getByRole("button", { name: "Send application" }).press("Enter");
const sent = (page: Page) =>
  expect(page.getByRole("status")).toContainText("check your email");

test("a person applies, confirms, and follows the application", async ({
  open,
}) => {
  const page = await open("ama");
  const email = `ama-${mark()}@example.com`;
  await page.goto(job);
  await page.getByRole("link", { name: "Apply for this job" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Apply");
  await accessible(page);
  await send(page);
  await expect(page.locator("form")).toContainText("Enter your name.");
  await expect(page.locator("form")).toContainText("Choose your CV.");

  await fill(page, email, cv(word, "My CV.docx"));
  await send(page);
  await sent(page);
  await accessible(page);

  const link = await mailed(email, "Confirm");
  await page.goto(link);
  await expect(page.getByText("My CV.docx")).toBeVisible();
  await accessible(page);
  await page.getByRole("button", { name: "Confirm and send" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Your application",
  );
  await expect(async () => {
    await page.reload();
    await expect(page.locator(".message")).toContainText(
      "Fennimore & Dray has your application",
    );
  }).toPass();
  await accessible(page);
  await mailed(email, "Application sent");

  // The page gives nothing away about the first application.
  const other = await open("somebody");
  await fill(other, email);
  await send(other);
  await sent(other);
  await mailed(email, "You have already applied");
  const wrong = link.slice(0, -3) + "xyz";
  await other.goto(wrong);
  await expect(other.getByRole("heading", { level: 1 })).toHaveText(
    "This link does not work",
  );
});

test("a harmful CV is refused, and another can be sent", async ({ open }) => {
  const page = await open("ama");
  const email = `ama-${mark()}@example.com`;
  await fill(page, email, cv(testVirus));
  await send(page);
  await sent(page);
  const link = await mailed(email, "Confirm");
  await page.goto(link);
  await page.getByRole("button", { name: "Confirm and send" }).click();
  await expect(async () => {
    await page.reload();
    await expect(page.locator(".problem").first()).toContainText(
      "We need your CV again.",
    );
  }).toPass();
  await accessible(page);
  await page.getByLabel("Your CV").setInputFiles(cv());
  await page.getByRole("button", { name: "Send CV" }).click();
  await expect(page.locator(".message")).toContainText("Sent.");
});

test("a wrong file is refused, and the answers stay", async ({ open }) => {
  const page = await open("ama");
  await fill(page, "ama@example.com", cv(Buffer.from("MZ"), "cv.pdf"));
  await send(page);
  await expect(page.locator("form")).toContainText("PDF or a Word file");
  await expect(page.getByLabel("Your name")).toHaveValue("Ama Example");
  // Too large: refused in the browser, before anything is sent.
  let requests = 0;
  page.on("request", (one) => {
    if (one.method() === "POST") requests++;
  });
  await page
    .getByLabel("Your CV")
    .setInputFiles(cv(Buffer.concat([pdf, Buffer.alloc(5 * 1024 * 1024)])));
  await send(page);
  await expect(page.locator("form")).toContainText("5 MB or less");
  expect(requests).toBe(0);
});

test("the server has its own limits", async ({ request }) => {
  const address = `/api${job.replace("/jobs", "/apply")}`;
  const post = (headers: Record<string, string>, data: Buffer | string) =>
    request.post(address, { headers, data });
  const form = { "content-type": "multipart/form-data; boundary=x" };
  // Several times, because a lost answer would only happen now and then.
  for (let n = 0; n < 5; n++)
    expect((await post(form, Buffer.alloc(7 * 1024 * 1024))).status()).toBe(
      413,
    );
  expect((await post(form, "not a form")).status()).toBeLessThan(500);
  // Another site must not be able to send this form for its visitors.
  const foreign = { ...form, "sec-fetch-site": "cross-site" };
  expect((await post(foreign, "x")).status()).toBe(403);
});
