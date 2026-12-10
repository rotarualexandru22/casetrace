import { expect, test } from "@playwright/test";

const password = process.env.DEMO_USER_PASSWORD ?? "";

// Read-only journey: a QA reviewer reads the dashboard and follows a count to the alert queue.
test("a QA reviewer reads the dashboard and opens a rule's alerts from it", async ({ page }) => {
  expect(password, "DEMO_USER_PASSWORD must be set").not.toBe("");

  await page.goto("/dashboard");
  await page.getByLabel("Email").fill("qa@example.com");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  for (const title of ["1. Alerts per rule", "2. Case ageing", "3. Due dates", "4. Dispositions"]) {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  }
  await expect(page.getByText(/as of \d{2} \w{3} \d{4}, \d{2}:\d{2} UTC/)).toBeVisible();

  // The seeded dataset holds 229 alerts; other journeys change their status, never their number.
  const alerts = page.getByRole("table", { name: "Alerts per rule" });
  await expect(alerts.getByRole("row", { name: /^All rules/ })).toContainText("229");

  await alerts.getByRole("link", { name: /^\d+ STRUCTURING alerts$/ }).click();
  await expect(page).toHaveURL(/\/alerts\?status=all&rule=STRUCTURING$/);
});
