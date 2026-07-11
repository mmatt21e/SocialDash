import { expect, test } from "@playwright/test";

// Runs on both desktop and mobile projects (see playwright.config.ts).
test("sign-in page renders and unauthenticated app routes redirect", async ({ page }) => {
  await page.goto("/dashboards");
  await page.waitForURL("**/sign-in**");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Try the demo/ })).toBeVisible();
});

test("mobile navigation drawer works after demo sign-in", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile-only check");

  await page.goto("/sign-in");
  await page.getByRole("button", { name: /Try the demo/ }).click();
  await page.waitForURL("**/dashboards", { timeout: 20000 });

  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
  await page.getByRole("link", { name: "Connected Accounts" }).click();
  await page.waitForURL("**/accounts");
  await expect(page.getByRole("heading", { name: "Connected Accounts" })).toBeVisible();
});
