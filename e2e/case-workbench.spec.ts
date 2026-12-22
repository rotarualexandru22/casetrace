import { expect, test, type Page } from "@playwright/test";

const password = process.env.DEMO_USER_PASSWORD ?? "";

async function signIn(page: Page, path: string, email = "analyst2@example.com") {
  expect(password, "DEMO_USER_PASSWORD must be set").not.toBe("");
  await page.goto(path);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("an assigned alert becomes a case and goes through RFI, investigation, QA return, approval and closure", async ({
  page,
  browser,
}) => {
  await signIn(page, "/login?next=%2Falerts");

  // Assigning the strongest unreviewed alert opens a case named after it, behind a short wait.
  await page.locator("[data-alert-row]").first().focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Assign to me" }).last().click();
  await expect(page.getByRole("dialog", { name: /^Opening AL-\d+ as a case$/ })).toBeVisible();
  // The drawer footer links to the case too; the toast is the cue that follows the assign.
  await page
    .getByRole("status")
    .getByRole("link", { name: /^Open AL-\d+$/ })
    .click({ timeout: 10_000 });
  await expect(page).toHaveURL(/\/cases\/\d+$/);
  await expect(page.getByRole("heading", { level: 1, name: /^AL-\d+/ })).toBeVisible();
  await expect(page.getByText("From alert")).toBeVisible();

  // The case is worked as a list of tasks; each opens in the middle pane. A task name reads
  // "Red flags , done": the browser puts a space between the name and its state.
  const task = (name: string | RegExp) =>
    page.getByRole("navigation", { name: "Case tasks" }).getByRole("button", { name });

  await page.getByRole("button", { name: "Start investigation" }).click();
  // The button disappears; keyboard focus must not fall back to the top of the page.
  await expect(page.getByRole("heading", { level: 2, name: "Scope" })).toBeVisible();
  await expect(page.locator("body")).not.toBeFocused();

  await task(/^Request further information/).click();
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

  const send = page.getByRole("button", { name: "Send to QA", exact: true });

  // Scope: the alert in the analyst's words and the period under review.
  await task(/^Scope/).click();
  await page
    .getByLabel("The alert in your own words")
    .fill("Payments that do not fit the customer.");
  await page.getByRole("combobox", { name: "Review from" }).fill("01/11/2025");
  await page.getByRole("combobox", { name: "Review to" }).fill("31/10/2026");
  await page.getByRole("button", { name: "Save scope" }).click();
  await expect(page.getByText("Top senders").first()).toBeVisible();

  // Red flags: choosing one from the catalogue adds it to the list straight away.
  await task(/^Red flags/).click();
  // A person focuses the picker before choosing; the list growing must not take focus away.
  const picker = page.getByLabel("Add a red flag from the catalogue");
  await picker.focus();
  await picker.selectOption("no_economic_purpose");
  await expect(task(/^Red flags ?, done$/)).toBeVisible();
  await expect(picker).toBeFocused();

  // Analysis and decision: unsaved text keeps the case from going to QA.
  await task(/^Analysis/).click();
  await page
    .getByLabel("What is happening on the account")
    .fill("Money moves on without a purpose.");
  await task(/^Decision/).click();
  await expect(send).toBeDisabled();
  await task(/^Analysis/).click();
  await page.getByRole("button", { name: "Save analysis" }).click();
  await task(/^Decision/).click();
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
  await task(/^Decision ?, done$/).click();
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
  // The audit trail lives in the evidence pane's History tab.
  await reviewer.getByRole("tab", { name: "History" }).click();
  await expect(reviewer.getByRole("cell", { name: "Approved by QA and closed" })).toBeVisible();
  await reviewer.context().close();
});

test("an analyst takes the next referral from the queue and opens its case", async ({ page }) => {
  await signIn(page, "/login");

  await expect(page.getByRole("heading", { level: 1, name: "My work" })).toBeVisible();
  await page.getByRole("button", { name: "Take next SAR" }).click();
  // The fetch shows a blocking wait of 3 to 5 seconds before the SAR opens.
  await expect(page.getByRole("dialog", { name: "Fetching the next SAR" })).toBeVisible();
  await expect(page).toHaveURL(/\/sars\/\d+$/, { timeout: 10_000 });
  await page.getByRole("button", { name: "Open case" }).click();
  await expect(page).toHaveURL(/\/cases\/\d+$/);
  await expect(page.getByRole("button", { name: "Start investigation" })).toBeVisible();
});

test("an analyst writes a SAR about a customer in steps and files it to the queue", async ({
  page,
}) => {
  await signIn(page, "/sars/new");

  // Customers with alerts are suggested as the name is typed; choosing one opens the SAR form.
  const name = page.getByRole("combobox", { name: "Customer name" });
  await name.fill("a");
  await page.getByRole("option").first().click();
  await expect(page).toHaveURL(/\/sars\/\d+$/);
  await expect(page.getByRole("list", { name: "Where this SAR stands" })).toHaveCount(0);

  // A step with a missing required section cannot be passed.
  await page.getByRole("button", { name: "Next: What happened" }).click();
  await page.getByRole("button", { name: "Next: Why and evidence" }).click();
  const summary = page.getByLabel("Summary (required)");
  await expect(summary).toBeFocused();
  await expect(page.getByText("Write at least 10 characters.")).toBeVisible();
  await summary.fill("Repeated payments that do not fit the declared activity.");
  await page.getByRole("button", { name: "Next: Why and evidence" }).click();
  await page
    .getByLabel("Why suspicious (required)")
    .fill("The pattern has no visible business purpose.");
  await page.getByRole("button", { name: "Next: Review and file" }).click();
  await page.getByRole("button", { name: "File to the queue" }).click();
  await expect(page.getByText("In the queue").first()).toBeVisible();
});
