import { expect, type Page } from "@playwright/test";
import {
  accessible,
  company,
  confirm,
  mailed,
  mark,
  password,
  register,
  test,
} from "./people";

const alert = (page: Page) => page.locator("form [role=alert]");

async function signIn(page: Page, email: string, word: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(word);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function choosePassword(page: Page, email: string, word: string) {
  await page.goto("/sign-in");
  await page.getByRole("link", { name: "Forgotten your password?" }).click();
  await expect(page).toHaveURL("/forgot-password");
  await page.getByLabel("Work email").fill(email);
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page.getByRole("status")).toContainText("Check your email");
  const link = await mailed(email, "Choose");
  await page.goto(link);
  await page.getByLabel("New password").fill(word);
  await accessible(page);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("status")).toContainText("password is saved");
  return link;
}

test("an address must be confirmed before signing in", async ({ open }) => {
  const page = await open("owner");
  const email = `ada-${mark()}@example.com`;
  await page.goto("/register");
  await register(page, "Ada", email);
  await expect(page.getByText("Check your email.")).toBeVisible();
  await accessible(page);
  await signIn(page, email, password);
  await expect(alert(page)).toContainText("Confirm your address first");

  // Mail scanners open links. That alone must change nothing.
  const link = await mailed(email, "Confirm");
  const scanner = await open("scanner");
  await scanner.goto(link);
  await accessible(scanner);
  await signIn(page, email, password);
  await expect(alert(page)).toContainText("Confirm your address first");

  await page.goto(link);
  await expect(page.getByLabel("Work email")).toHaveValue(email);
  await confirm(page);
  await expect(page).toHaveURL("/company/start");

  await page.goto("/confirm?token=broken");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "This link is not complete",
  );
});

test("a stranger cannot use your address to get in", async ({ open }) => {
  const stranger = await open("stranger");
  const email = `vera-${mark()}@example.com`;
  await stranger.goto("/register");
  await register(stranger, "Not Vera", email);
  await expect(stranger.getByText("Check your email.")).toBeVisible();

  // Vera opens the link, but only the stranger knows the password.
  const vera = await open("vera");
  await vera.goto(await mailed(email, "Confirm"));
  await confirm(vera, "what vera would type");
  await expect(alert(vera)).toContainText(
    "The email address or password is not right.",
  );
  await signIn(stranger, email, password);
  await expect(alert(stranger)).toContainText("Confirm your address first");

  // She registers herself. The page does not say that the address is known.
  await vera.goto("/register");
  await register(vera, "Vera", email);
  await expect(vera.getByText("Check your email.")).toBeVisible();
  expect(await mailed(email, "You already have")).toContain("/forgot-password");
  await choosePassword(vera, email, "vera knows this one");
  await signIn(vera, email, "vera knows this one");
  await expect(vera).toHaveURL("/company/start");
  await signIn(stranger, email, password);
  await expect(alert(stranger)).toContainText(
    "The email address or password is not right.",
  );
});

test("a new password signs out every device", async ({ open }) => {
  const thief = await open("thief");
  const { email } = await company(thief);
  const owner = await open("owner");
  const link = await choosePassword(owner, email, "a brand new password");
  await mailed(email, "Your password was changed");
  await thief.goto("/company");
  await expect(thief).toHaveURL("/sign-in");
  await owner.goto(link);
  await expect(owner.getByRole("heading", { level: 1 })).toHaveText(
    "This link no longer works",
  );
  await signIn(owner, email, password);
  await expect(alert(owner)).toContainText(
    "The email address or password is not right.",
  );
  await signIn(owner, email, "a brand new password");
  await expect(owner.getByRole("heading", { level: 1 })).toHaveText("Jobs");
});

test("asking for a password does not show who has an account", async ({
  open,
}) => {
  const page = await open("visitor");
  await page.goto("/forgot-password");
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(alert(page)).toContainText("Write your full email address");
  await accessible(page);
  await page.getByLabel("Work email").fill(`nobody-${mark()}@example.com`);
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page.getByRole("status")).toContainText("Check your email");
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
    "The email address or password is not right.",
  );
  await button.click();
  await expect(page.locator("form [role=alert]")).toContainText(
    "Too many tries",
  );
});
