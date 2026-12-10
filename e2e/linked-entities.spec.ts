import { expect, test } from "@playwright/test";

const password = process.env.DEMO_USER_PASSWORD ?? "";

// Read-only journey: the shell company referral shows the other companies behind the same director.
test("a QA reviewer sees why other customers are linked to a SAR's subject", async ({ page }) => {
  expect(password, "DEMO_USER_PASSWORD must be set").not.toBe("");

  await page.goto("/sars?view=all");
  await page.getByLabel("Email").fill("qa@example.com");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  const referral = page.getByRole("row", { name: /periodic review found a business/ });
  await referral.getByRole("link").first().click();

  const panel = page.getByRole("region", { name: /^Linked customers \(\d+\)$/ });
  await expect(panel).toBeVisible();
  // One nominee director runs every shell company in the demo data.
  await expect(panel.getByText("Same director or owner").first()).toBeVisible();
  await expect(
    panel.getByText(/director of the subject, director of this customer/).first(),
  ).toBeVisible();
  await expect(panel.getByText("A link is a lead, not proof", { exact: false })).toBeVisible();
});
