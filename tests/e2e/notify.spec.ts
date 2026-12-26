import { expect } from "@playwright/test";
import { pdf } from "../files";
import { accessible, company, fillJob, mailed, mark, test } from "./people";

test("a recruiter emails an applicant and sets a time", async ({ open }) => {
  test.setTimeout(150_000);
  const owner = await open("owner");
  await company(owner);
  await fillJob(owner, "Payroll Lead");
  await owner.getByRole("button", { name: "Save and publish" }).click();
  await expect(owner.getByRole("status")).toContainText("up to date");
  const own = new URL(owner.url()).pathname;
  const link = owner.getByRole("link", { name: "See the public page" });
  const address = (await link.getAttribute("href"))!;

  const ama = await open("ama");
  const email = `ama-${mark()}@example.com`;
  await ama.goto(`${address}/apply`);
  await ama.getByLabel("Your name").fill("Ama Example");
  await ama.getByLabel("Email").fill(email);
  await ama
    .getByLabel("Your CV")
    .setInputFiles({ name: "cv.pdf", mimeType: "", buffer: pdf });
  await ama.getByRole("button", { name: "Send application" }).click();
  await expect(ama.getByRole("status")).toContainText("check your email");
  await ama.goto(await mailed(email, "Confirm"));
  await ama.getByRole("button", { name: "Confirm and send" }).click();

  await owner.goto("/company/emails");
  await owner
    .getByLabel("Interview email")
    .fill("Hello {name}, shall we meet? {company}");
  await owner.getByRole("button", { name: "Save" }).nth(1).click();
  await expect(owner.getByRole("status")).toHaveText("Saved.");
  await accessible(owner);

  await owner.goto(`${own}/applicants`);
  await owner.getByRole("link", { name: "Ama Example" }).click();
  await owner.getByLabel("Move to").selectOption("interview");
  await expect(owner.getByLabel("The email")).toHaveValue(
    /^Hello Ama Example, shall we meet\?/,
  );
  await accessible(owner);
  await owner.getByRole("button", { name: "Move", exact: true }).click();
  await expect(owner.getByRole("status")).toHaveText("Moved.");
  await expect(owner.locator(".history")).toContainText("An email goes");

  await owner.getByRole("button", { name: "Set the time" }).click();
  await expect(owner.locator(".problem")).toContainText("3 answers");
  const day = new Date(Date.now() + 5 * 86_400_000).toISOString();
  await owner.getByLabel("Day").fill(day.slice(0, 10));
  await owner.getByLabel("Time", { exact: true }).fill("10:30");
  await owner.getByLabel("Where").fill("Room 2");
  await owner.getByRole("button", { name: "Set the time" }).click();
  await expect(owner.getByRole("status")).toHaveText("Time saved.");
  await expect(owner.getByText("10:30, Accra time")).toBeVisible();
  await accessible(owner);

  await owner.getByRole("button", { name: "Do not send it" }).click();
  await expect(owner.getByRole("status")).toContainText("will not be sent");
  await expect(owner.locator(".history")).toContainText("was stopped");
});

test("a visitor gets a job alert and stops it", async ({ open }) => {
  const kofi = await open("kofi");
  const email = `kofi-${mark()}@example.com`;
  await kofi.goto("/jobs?hours=full_time");
  await kofi
    .getByRole("link", { name: "Email me new jobs like these" })
    .click();
  await expect(kofi.getByRole("heading", { level: 1 })).toHaveText(
    "Email me new jobs",
  );
  await accessible(kofi);
  await kofi.getByRole("button", { name: "Send me a link" }).click();
  await expect(kofi.locator(".problem")).toContainText("email address");
  await kofi.getByLabel("Your email address").fill(email);
  await kofi.getByRole("button", { name: "Send me a link" }).click();
  await expect(kofi.getByRole("status")).toContainText("We sent a link");

  await kofi.goto(await mailed(email, "Confirm your job alert"));
  await accessible(kofi);
  await kofi.getByRole("button", { name: "Confirm the alert" }).click();
  await expect(kofi.getByRole("status")).toContainText("Confirmed");
  await kofi.getByRole("button", { name: "Stop this alert" }).click();
  await expect(kofi.getByRole("heading", { level: 1 })).toHaveText(
    "Alert stopped",
  );
});
