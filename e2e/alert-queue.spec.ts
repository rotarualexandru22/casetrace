import { expect, test } from "@playwright/test";

const password = process.env.DEMO_USER_PASSWORD ?? "";

test("an analyst signs in, opens the queue and reads an alert", async ({ page }) => {
  expect(password, "DEMO_USER_PASSWORD must be set").not.toBe("");

  // A signed-out visitor is sent to the login page and brought back afterwards.
  await page.goto("/alerts");
  await expect(page).toHaveURL(/\/login\?next=%2Falerts$/);
  await page.getByLabel("Email").fill("analyst1@example.com");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Alert queue" })).toBeVisible();
  const rows = page.locator("[data-alert-row]");
  await expect(rows).toHaveCount(25);

  // Opening and closing the evidence works from the keyboard and returns focus to the row.
  const first = rows.first();
  await first.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/alert=\d+/);
  await expect(page.getByRole("heading", { name: /Tests applied/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Supporting transactions/ })).toBeVisible();
  // Escape on the shortcut help leaves the evidence open and gives focus back.
  await expect(first).toBeFocused();
  await page.keyboard.press("?");
  const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(help).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();
  await expect(page).toHaveURL(/alert=\d+/);
  await expect(first).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/alerts$/);
  await expect(first).toBeFocused();
});
