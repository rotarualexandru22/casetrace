import { expect, test } from "@playwright/test";

const password = process.env.ADMIN_USER_PASSWORD ?? "";

// Read-only journey: the dry run writes no alerts and nothing is saved, so the test can repeat.
test("an admin dry runs a threshold change and sees what saving would need", async ({ page }) => {
  expect(password, "ADMIN_USER_PASSWORD must be set").not.toBe("");

  await page.goto("/rules");
  await page.getByLabel("Email").fill("admin@example.com");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Rules" })).toBeVisible();
  const structuring = page.getByRole("row", { name: /STRUCTURING/ });
  await expect(structuring).toContainText("100%");
  await structuring.getByRole("link", { name: "STRUCTURING" }).click();

  await expect(page.getByRole("heading", { name: /Structuring below/ })).toBeVisible();
  const deposits = page.getByLabel("Deposits needed");
  await expect(deposits).toHaveValue("3");
  await deposits.fill("2");
  await expect(page.getByText("In use: 3.")).toBeVisible();

  const save = page.getByRole("button", { name: /Save as version/ });
  await expect(save).toBeDisabled();
  await expect(page.getByText("Run a dry run of these values first.")).toBeVisible();

  await page.getByRole("button", { name: "Run dry run" }).click();
  const result = page.getByRole("table", { name: /Dry run/ });
  await expect(result.getByRole("row", { name: /^Recall/ })).toContainText("100%");
  await expect(page.getByText("Nothing was written.", { exact: false })).toBeVisible();

  await page.getByLabel("Reason for the change").fill("Catch two-deposit bursts as well.");
  await expect(save).toBeEnabled();

  // Editing after the dry run makes it stale again.
  await deposits.fill("4");
  await expect(save).toBeDisabled();
});
