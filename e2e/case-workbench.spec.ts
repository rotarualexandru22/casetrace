import { expect, test, type Page } from "@playwright/test";

const password = process.env.DEMO_USER_PASSWORD ?? "";

async function signIn(page: Page, path: string, email = "analyst2@example.com") {
  expect(password, "DEMO_USER_PASSWORD must be set").not.toBe("");
  await page.goto(path);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("a case goes from SAR to RFI, investigation, QA return, approval and closure", async ({
  page,
  browser,
}) => {
  await signIn(page, "/login?next=%2Falerts");

  // Take the strongest unreviewed alert and write a SAR from it.
  await page.locator("[data-alert-row]").first().focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Assign to me" }).last().click();
  // Cancelling the alert chooser gives focus back to the button that opened it.
  const writeSar = page.getByRole("button", { name: "Write SAR" });
  await writeSar.click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(writeSar).toBeFocused();
  await writeSar.click();
  await expect(page.getByRole("group", { name: "Write SAR" })).toBeFocused();
  await page.getByRole("button", { name: /^Confirm with/ }).click();
  await expect(page).toHaveURL(/\/sars\/\d+$/);

  // The required sections block filing until the author has written them.
  await page.getByRole("button", { name: "File and take it" }).click();
  const summary = page.getByLabel("Summary (required)");
  await expect(summary).toBeFocused();
  await summary.fill("Repeated payments that do not fit the declared activity.");
  await page
    .getByLabel("Why suspicious (required)")
    .fill("The pattern matches the linked alerts and has no visible purpose.");
  await page.getByRole("button", { name: "File and take it" }).click();

  await page.getByRole("button", { name: "Open case" }).click();
  await expect(page).toHaveURL(/\/cases\/\d+$/);
  await expect(page.getByRole("heading", { level: 1, name: /^CS-\d+/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "SARs (1)" })).toBeVisible();

  await page.getByRole("button", { name: "Start investigation" }).click();
  // The button disappears; keyboard focus must not fall back to the top of the page.
  await expect(page.getByRole("heading", { name: "Investigation" })).toBeVisible();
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
  const rfis = page.getByRole("region", { name: /^Requests for information/ });
  await rfis.getByLabel("Outcome").selectOption("satisfactory");
  await page.getByLabel("Assessment").fill("The documents explain the activity.");
  await page.getByRole("button", { name: "Close RFI" }).click();

  const step = (name: string) =>
    page.getByRole("navigation", { name: "Investigation steps" }).getByRole("button", { name });
  const send = page.getByRole("button", { name: "Send to QA" });

  // Step 1: the SAR in the analyst's words and the period under review.
  await page.getByLabel("The SAR in your own words").fill("Payments that do not fit the customer.");
  await page.getByLabel("Review from").fill("2025-11-01");
  await page.getByLabel("Review to").fill("2026-10-31");
  await page.getByRole("button", { name: "Save scope" }).click();
  await expect(page.getByText("Top senders").first()).toBeVisible();

  // Step 2: add a red flag from the catalogue.
  await step("2. Red flags").click();
  await page.getByLabel("Add a red flag from the catalogue").selectOption("no_economic_purpose");
  await page.getByRole("button", { name: "Add as confirmed" }).click();
  await expect(step("2. Red flags · done")).toBeVisible();
  await expect(page.getByLabel("Add a red flag from the catalogue")).toBeFocused();

  // Steps 3 and 4: unsaved text keeps the case from going to QA.
  await step("3. Analysis").click();
  await page
    .getByLabel("What is happening on the account")
    .fill("Money moves on without a purpose.");
  await step("4. Decision").click();
  await expect(send).toBeDisabled();
  await step("3. Analysis").click();
  await page.getByRole("button", { name: "Save analysis" }).click();
  await step("4. Decision").click();
  await page.getByLabel("Outcome", { exact: true }).selectOption("escalate");
  await page.getByLabel("Why this outcome").fill("The confirmed red flag is not explained.");
  await page.getByRole("button", { name: "Save decision" }).click();
  await send.click();
  await expect(page.getByText("Submitted to QA; the case is now read-only.")).toBeVisible();
  await expect(page.locator("#case-actions")).toBeFocused();
  const caseUrl = page.url();

  // A second person reviews it: first a return with a reason.
  const reviewer = await (await browser.newContext()).newPage();
  await signIn(reviewer, "/login", "qa@example.com");
  await expect(reviewer.getByRole("heading", { level: 1, name: "QA review" })).toBeVisible();
  await reviewer.goto(caseUrl);
  const mark = async (value: "Pass" | "Fail") => {
    await expect(reviewer.getByRole("radio", { name: value })).toHaveCount(6);
    for (const radio of await reviewer.getByRole("radio", { name: value }).all()) {
      await radio.check();
    }
  };
  await mark("Fail");
  await expect(reviewer.getByRole("button", { name: "Approve and close" })).toBeDisabled();
  await reviewer.getByLabel("Analysis insufficient").check();
  await reviewer.getByLabel("Comment (required for a return)").fill("Compare it with the profile.");
  await reviewer.getByRole("button", { name: "Return to analyst" }).click();
  await expect(reviewer.getByText(/^Returned by Quinn Reviewer/)).toBeVisible();

  // The analyst sends it again and QA approves it.
  await page.reload();
  await expect(page.getByText(/^QA returned this case/)).toBeVisible();
  await step("4. Decision · done").click();
  await send.click();
  await expect(page.getByText("Submitted to QA; the case is now read-only.")).toBeVisible();
  await reviewer.reload();
  await mark("Pass");
  await reviewer.getByRole("button", { name: "Approve and close" }).click();
  await expect(
    reviewer
      .getByText("Closed cases are read-only.")
      .or(reviewer.getByText("Your role reads cases but does not work them.")),
  ).toBeVisible();
  await expect(reviewer.getByText("Closed: escalated ·")).toBeVisible();
  await expect(reviewer.getByRole("cell", { name: "Approved by QA and closed" })).toBeVisible();
  await reviewer.context().close();
});

test("an analyst takes the next referral from the queue and opens its case", async ({ page }) => {
  await signIn(page, "/login");

  await expect(page.getByRole("heading", { level: 1, name: "My work" })).toBeVisible();
  await page.getByRole("button", { name: "Take next SAR" }).click();
  await expect(page).toHaveURL(/\/sars\/\d+$/);
  await page.getByRole("button", { name: "Open case" }).click();
  await expect(page).toHaveURL(/\/cases\/\d+$/);
  await expect(page.getByRole("button", { name: "Start investigation" })).toBeVisible();
});
