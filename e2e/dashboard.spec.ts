import { expect, test } from "@playwright/test";

// Primary workflow: register -> default dashboard -> connect demo accounts ->
// add a widget -> see normalized demo data -> widget actions.

test.describe("core dashboard flow", () => {
  test.skip(({ isMobile }) => isMobile, "desktop editor flow");

  test("sign up, connect demo accounts, add and manage widgets", async ({ page }) => {
    const email = `e2e-${Date.now()}@example.com`;

    // --- register -------------------------------------------------------
    await page.goto("/sign-up");
    await page.getByLabel("Name").fill("E2E User");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("e2e-password-123");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL("**/dashboards");

    // Default dashboard exists.
    await expect(page.getByText("My Dashboard")).toBeVisible();

    // --- connect demo accounts -------------------------------------------
    await page.goto("/accounts");
    await page.getByRole("button", { name: "Add demo accounts" }).first().click();
    await page.getByText("Aurora Coffee Co.").first().click();
    await page.getByRole("button", { name: /^Connect/ }).click();
    await expect(page.getByText("Demo accounts connected")).toBeVisible({ timeout: 20000 });
    await expect(page.getByText("demo data").first()).toBeVisible();

    // --- open dashboard and add a widget ---------------------------------
    await page.goto("/dashboards");
    await page.getByText("My Dashboard").click();
    await page.waitForURL("**/dashboards/**");
    await expect(page.getByRole("button", { name: "Add widget" })).toBeVisible();

    await page.getByRole("button", { name: "Add widget" }).click();
    await page.getByRole("button", { name: /^Feed/ }).click();
    await page.locator('label:has-text("Aurora")').first().click();
    await page.getByRole("button", { name: "Add widget", exact: true }).click();

    // The new feed widget renders demo posts from the normalized store.
    const feedWidget = page.locator('section[aria-label="Feed"]');
    await expect(feedWidget).toBeVisible();
    await expect(feedWidget.getByText(/Aurora Coffee/).first()).toBeVisible({ timeout: 20000 });

    // --- widget chrome actions -------------------------------------------
    await feedWidget.getByRole("button", { name: "Minimize widget" }).click();
    await expect(feedWidget.getByRole("button", { name: "Restore widget" })).toBeVisible();
    await feedWidget.getByRole("button", { name: "Restore widget" }).click();

    await feedWidget.getByRole("button", { name: "Maximize widget" }).click();
    await expect(page.getByRole("button", { name: "Close fullscreen widget" })).toBeVisible();
    await page.keyboard.press("Escape");

    // Remove with undo toast.
    await feedWidget.getByRole("button", { name: "More widget actions" }).click();
    await page.getByRole("menuitem", { name: "Remove widget" }).click();
    await expect(page.getByText("Widget removed")).toBeVisible();
    await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.locator('section[aria-label="Feed"]')).toBeVisible();

    // --- edit mode & save indicator ---------------------------------------
    await page.getByRole("button", { name: "Edit layout" }).click();
    await expect(page.getByRole("button", { name: "Undo layout change" })).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();
  });

  test("layout persists across sign-out and sign-in", async ({ page }) => {
    const email = `e2e-persist-${Date.now()}@example.com`;
    await page.goto("/sign-up");
    await page.getByLabel("Name").fill("Persist User");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("e2e-password-123");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL("**/dashboards");

    // Create a second dashboard from a template.
    await page.getByRole("button", { name: "New dashboard" }).click();
    await page.getByLabel("Name").fill("Persistence Board");
    await page.getByRole("button", { name: "Create" }).click();
    await page.waitForURL("**/dashboards/**");

    // Sign out, sign back in — dashboard must still exist.
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await page.waitForURL("**/sign-in**");

    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("e2e-password-123");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL("**/dashboards");
    await expect(page.getByText("Persistence Board")).toBeVisible();
  });
});
