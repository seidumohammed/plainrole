import { readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
import { pdf } from "../files";
import {
  accessible,
  company,
  fillJob,
  mailed,
  mark,
  register,
  test,
} from "./people";

const downloadCv = async (page: Page) => {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download CV" }).click(),
  ]);
  return download;
};

test("a team reviews a person who applied", async ({ open }) => {
  test.setTimeout(150_000);
  const owner = await open("owner");
  const { id, name } = await company(owner);
  await fillJob(owner, "Payroll Lead");
  await owner
    .getByLabel("Questions for applicants")
    .fill("Why do you want this job?");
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
  await ama.getByLabel("Why do you want this job?").fill("I like numbers.");
  await ama
    .getByLabel("Your CV")
    .setInputFiles({ name: "Ámà's CV.pdf", mimeType: "", buffer: pdf });
  await ama.getByRole("button", { name: "Send application" }).click();
  await expect(ama.getByRole("status")).toContainText("check your email");
  const progress = await mailed(email, "Confirm");

  // Nobody sees an application that is not confirmed.
  await owner.goto(`${own}/applicants`);
  await expect(owner.getByText("Nobody is at this step.")).toBeVisible();
  await ama.goto(progress);
  await ama.getByRole("button", { name: "Confirm and send" }).click();
  await expect(ama.getByRole("heading", { level: 1 })).toHaveText(
    "Your application",
  );

  await owner.goto("/company");
  await owner.getByRole("link", { name: "1 new applicant" }).click();
  await accessible(owner);
  await owner.getByRole("link", { name: "Ama Example" }).click();
  await expect(owner.getByRole("heading", { level: 1 })).toHaveText(
    "Ama Example",
  );
  await expect(owner.getByText("I like numbers.")).toBeVisible();
  await expect(async () => {
    await owner.reload();
    await expect(
      owner.getByRole("button", { name: "Download CV" }),
    ).toBeVisible({ timeout: 1000 });
  }).toPass();
  await accessible(owner);
  const page = new URL(owner.url()).pathname;

  const file = await downloadCv(owner);
  expect(file.suggestedFilename()).toBe("Ámà's CV.pdf");
  expect(await readFile(await file.path())).toEqual(pdf);
  await owner.reload();
  await expect(owner.locator(".history")).toContainText(
    "Olive Owner downloaded the CV",
  );

  await owner.getByLabel("Add a note").fill("Call her on Monday.");
  await owner.getByRole("button", { name: "Save note" }).click();
  await expect(owner.getByRole("status")).toHaveText("Note saved.");
  await expect(owner.getByLabel("Add a note")).toHaveValue("");

  // Two people decide at once. The second is told, and changes nothing.
  const second = await owner.context().newPage();
  await second.goto(page);
  await owner.getByLabel("Move to").selectOption("interview");
  await owner.getByRole("button", { name: "Move", exact: true }).click();
  await expect(owner.getByRole("status")).toHaveText("Moved.");
  await second.getByLabel("Move to").selectOption("turned_down");
  await second.getByRole("button", { name: "Move", exact: true }).click();
  await expect(second.getByRole("status")).toContainText("Nothing was changed");
  await expect(second.locator(".history")).toContainText("New to Interview");
  await accessible(second);
  // The applicant sees a move only after half an hour.
  await ama.reload();
  await expect(ama.getByText("has not decided anything yet")).toBeVisible();

  // A hiring manager reaches the applicant only while chosen for the job.
  await owner.goto("/company/team");
  await owner.getByLabel("Their work email").fill(`max-${id}@example.com`);
  await owner
    .getByLabel("Role", { exact: true })
    .selectOption("hiring_manager");
  await owner.getByRole("button", { name: "Send invitation" }).click();
  const manager = await open("manager");
  await manager.goto(await mailed(`max-${id}@example.com`, "Join"));
  await manager.getByRole("link", { name: "Create an account" }).click();
  await register(manager, "Max Manager", null);
  await manager.getByRole("button", { name: `Join ${name}` }).click();
  await expect(manager.getByText("No jobs yet.")).toBeVisible();
  const cv = `/api/applicants/${page.split("/").at(-1)}/cv`;
  expect((await manager.goto(page))?.status()).toBe(404);
  expect((await manager.request.post(cv)).status()).toBe(404);
  const choose = async (chosen: boolean) => {
    await owner.goto(own);
    await owner.getByLabel("Max Manager").setChecked(chosen);
    await owner.getByRole("button", { name: "Save hiring managers" }).click();
    await expect(owner.getByRole("status")).toContainText("saved");
  };
  await choose(true);
  await manager.goto(page);
  await expect(manager.getByLabel("Move to")).toHaveCount(0);
  await downloadCv(manager);
  await choose(false);
  expect((await manager.goto(page))?.status()).toBe(404);
  expect((await manager.request.post(cv)).status()).toBe(404);

  // Strangers, plain links and other sites get nothing.
  expect((await ama.request.post(cv)).status()).toBe(404);
  expect((await owner.request.get(cv)).status()).toBe(405);
  const foreign = { "sec-fetch-site": "cross-site" };
  expect((await owner.request.post(cv, { headers: foreign })).status()).toBe(
    404,
  );
  const answer = await owner.request.post(cv);
  expect(answer.headers()).toMatchObject({
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
  });
  expect(answer.headers()["content-disposition"]).toMatch(/^attachment;/);
});
