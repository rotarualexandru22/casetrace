import { expect, test } from "@playwright/test";

const password = process.env.DEMO_USER_PASSWORD ?? "";

test("an analyst takes an alert to a case, through an RFI and on to QA", async ({ page }) => {
  expect(password, "DEMO_USER_PASSWORD must be set").not.toBe("");

  await page.goto("/login?next=%2Falerts");
  await page.getByLabel("Email").fill("analyst2@example.com");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  // Take the strongest unreviewed alert and open a case from it.
  await page.locator("[data-alert-row]").first().focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Assign to me" }).last().click();
  // Cancelling the alert chooser gives focus back to the button that opened it.
  const openCase = page.getByRole("button", { name: "Open a case" });
  await openCase.click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(openCase).toBeFocused();
  await openCase.click();
  await expect(page.getByRole("group", { name: "Open a case" })).toBeFocused();
  await page.getByRole("button", { name: /^Confirm with/ }).click();
  await expect(page).toHaveURL(/\/cases\/\d+$/);
  await expect(page.getByRole("heading", { level: 1, name: /^CS-\d+/ })).toBeVisible();

  await page.getByRole("button", { name: "Start investigation" }).click();
  // The button disappears; keyboard focus must not fall back to the top of the page.
  await expect(page.getByRole("button", { name: "Submit to QA" })).toBeVisible();
  await expect(page.locator("body")).not.toBeFocused();

  await page.getByRole("button", { name: "New RFI" }).click();
  const questions = page.getByLabel("Questions for the customer");
  await expect(questions).toBeFocused();
  await questions.fill("Please explain the origin and purpose of these payments.");
  await page.getByRole("button", { name: "Send RFI" }).click();
  await expect(page.getByText("Awaiting RFI ·")).toBeVisible();
  await expect(page.locator("body")).not.toBeFocused();

  // The demo controls move time on and stand in for the customer.
  await page.getByRole("button", { name: "Fast-forward to next step" }).click();
  await page.getByRole("button", { name: "Record first reminder" }).click();
  await page.getByRole("button", { name: "Simulate customer reply" }).click();
  await expect(page.getByRole("heading", { name: /^Simulated customer reply/ })).toBeVisible();
  await page.getByLabel("Outcome").selectOption("satisfactory");
  await page.getByLabel("Assessment").fill("The documents explain the activity.");
  await page.getByRole("button", { name: "Close RFI" }).click();

  await page.getByRole("button", { name: "Submit to QA" }).click();
  await page
    .getByLabel("Investigation summary for QA")
    .fill("Activity explained by the reply; recommend no further action.");
  await page.getByRole("button", { name: "Send to QA" }).click();
  await expect(page.getByText("Submitted to QA; the case is now read-only.")).toBeVisible();

  // The case appears in the list with its new state.
  await page.getByRole("link", { name: "All cases" }).click();
  await expect(page.getByRole("cell", { name: "Awaiting QA" })).toBeVisible();
});
