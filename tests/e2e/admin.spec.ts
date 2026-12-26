import { expect, type Page } from "@playwright/test";
import { codeFor, stepAt } from "../../src/admin/code";
import { adminPassword, admins } from "../admins";
import { accessible, company, fillJob, test } from "./people";

async function signIn(page: Page, who: (typeof admins)[number]) {
  await page.goto("/admin");
  await expect(page).toHaveURL("/admin/sign-in");
  await accessible(page);
  const fill = async (password: string) => {
    await page.getByLabel("Name", { exact: true }).fill(who.name);
    await page.getByLabel("Password").fill(password);
    await page
      .getByLabel("Code from your")
      .fill(codeFor(who.secret, stepAt(new Date())));
    await page.getByRole("button", { name: "Sign in" }).click();
  };
  await fill("the wrong password");
  await expect(page.getByText("That did not match.")).toBeVisible();
  // A wrong password does not use up the code.
  await fill(adminPassword);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Overview");
}

test("an administrator approves, hides and blocks", async ({ open }, {
  project,
}) => {
  test.setTimeout(150_000);
  const owner = await open("owner");
  const { name } = await company(owner, { approved: false });
  await expect(owner.getByText("We check every company")).toBeVisible();
  await fillJob(owner, "Payroll Lead");
  await owner.getByRole("button", { name: "Save and publish" }).click();
  await expect(owner.getByText("Not public yet.")).toBeVisible();
  await accessible(owner);
  const own = new URL(owner.url()).pathname;

  const admin = await open("admin");
  await signIn(admin, admins[project.name.includes("phone") ? 1 : 0]!);
  await accessible(admin);
  const menu = admin.getByRole("navigation", { name: "Administration" });
  await menu.getByRole("link", { name: "Companies" }).click();
  await accessible(admin);
  await admin.getByRole("link", { name }).click();
  await expect(admin.getByText("Payroll Lead")).toBeVisible();
  await accessible(admin);
  await admin.getByRole("button", { name: "Approve" }).click();
  await expect(
    admin.getByRole("link", { name: "Write a reason." }),
  ).toBeVisible();
  await admin.getByLabel("Reason").fill("The website and address match");
  await admin.getByRole("button", { name: "Approve" }).click();
  await expect(admin.getByRole("status")).toContainText("Saved.");

  // Now visitors can see the job, and report it.
  await owner.goto(own);
  const link = owner.getByRole("link", { name: "See the public page" });
  const address = (await link.getAttribute("href"))!;
  const visitor = await open("visitor");
  await visitor.goto(address);
  await visitor.getByRole("link", { name: "Report this job" }).click();
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(
    "Report a job",
  );
  await accessible(visitor);
  await visitor.getByRole("button", { name: "Send report" }).click();
  await expect(
    visitor.getByRole("link", { name: "Choose what is wrong." }),
  ).toBeVisible();
  await visitor.getByLabel("What is wrong?").selectOption("asks_for_money");
  await visitor.getByLabel("What did you see?").fill("They want a fee first.");
  await visitor.getByRole("button", { name: "Send report" }).click();
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(
    "Thank you",
  );

  await menu.getByRole("link", { name: "Reports" }).click();
  await accessible(admin);
  await admin
    .getByRole("listitem")
    .filter({ hasText: name })
    .getByRole("link", { name: "Payroll Lead" })
    .click();
  await expect(admin.getByText("They want a fee first.")).toBeVisible();
  await accessible(admin);
  await admin.getByLabel("Reason").fill("They ask for a fee");
  await admin.getByRole("button", { name: "Hide the job" }).click();
  await expect(admin.getByText("Hidden from visitors")).toBeVisible();
  expect((await visitor.goto(address))!.status()).toBe(404);
  await owner.goto(own);
  await expect(owner.getByText("has hidden this job")).toBeVisible();

  await admin.getByRole("link", { name, exact: true }).first().click();
  await expect(admin.getByRole("heading", { level: 1 })).toHaveText(name);
  await admin.getByLabel("Reason").fill("Asked applicants for money");
  await admin.getByRole("button", { name: "Block" }).click();
  await expect(admin.getByRole("status")).toContainText("Saved.");
  await owner.goto(`${own}/applicants`);
  await expect(owner).toHaveURL("/company/blocked");
  await expect(owner.getByText("Asked applicants for money")).toBeVisible();
  await accessible(owner);

  await menu.getByRole("link", { name: "Log" }).click();
  await expect(admin.getByText("They ask for a fee").first()).toBeVisible();
  await accessible(admin);
  await admin.getByRole("button", { name: "Sign out" }).click();
  await expect(admin).toHaveURL("/admin/sign-in");
  await admin.goto("/admin/log");
  await expect(admin).toHaveURL("/admin/sign-in");
});

test("nobody else gets into the administrator area", async ({ open }) => {
  const owner = await open("owner");
  await company(owner);
  for (const page of ["", "/companies", "/reports", "/jobs", "/log"]) {
    await owner.goto(`/admin${page}`);
    await expect(owner).toHaveURL("/admin/sign-in");
  }
  expect((await owner.goto("/admin/nothing"))!.status()).toBe(404);
});
