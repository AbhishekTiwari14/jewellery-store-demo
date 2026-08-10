import { expect, test, type Page } from "@playwright/test";

async function login(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email address").fill("owner@lunarae.example");
  await page.getByLabel("Password").fill("LunaraeDemo!2026");
  await page.getByRole("button", { name: "Sign in securely" }).click();
  await expect(page).toHaveURL(/\/$/);
}

test("owner searches, documents, notes, cancels and refunds an order", async ({ context, page }) => {
  test.setTimeout(120_000);
  await login(page);
  await page.getByRole("link", { name: /Orders/ }).click();
  await expect(page.getByRole("heading", { name: "Orders" })).toBeVisible();
  await page.getByLabel("Search").fill("ORD-E2E-OVERVIEW");
  await page.getByRole("button", { name: "Apply" }).click();
  const row = page.getByRole("row").filter({ hasText: "ORD-E2E-OVERVIEW" });
  await expect(row).toContainText("paid");
  await row.getByRole("link", { name: "Open" }).click();
  await expect(page).toHaveURL(/\/orders\/[a-f0-9]{24}$/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "ORD-E2E-OVERVIEW" })).toBeVisible({ timeout: 30_000 });

  const packingHref = await page.getByRole("link", { name: "Packing slip" }).getAttribute("href");
  if (packingHref === null) throw new Error("Packing slip link is unavailable.");
  const printPage = await context.newPage();
  await printPage.goto(packingHref);
  await expect(printPage.getByText("Packing slip", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(printPage.getByRole("columnheader", { name: "Unit price" })).toHaveCount(0);
  await printPage.close();

  await page.getByLabel("Add internal note").fill("Gift wrap and recipient details verified.");
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByText("Internal note added.")).toBeVisible();
  await expect(page.getByText("Gift wrap and recipient details verified.")).toBeVisible();

  await page.getByLabel("Demo cancellation / refund reason").fill("Customer requested a demo cancellation.");
  await page.getByRole("button", { name: "Cancel order" }).click();
  await expect(page.getByText(/Order cancelled; eligible inventory was restored once/)).toBeVisible();
  await expect(page.getByText("cancelled", { exact: true }).first()).toBeVisible();

  await page.getByLabel("Demo cancellation / refund reason").fill("Owner approved the demonstration refund.");
  await page.getByRole("button", { name: "Record demo refund" }).click();
  await expect(page.getByText(/Demo refund recorded/)).toBeVisible();
  await expect(page.getByText("refunded", { exact: true }).first()).toBeVisible();

  await page.getByRole("link", { name: "Back to orders" }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  expect((await downloadPromise).suggestedFilename()).toMatch(/^orders-\d{4}-\d{2}-\d{2}\.csv$/);
});
