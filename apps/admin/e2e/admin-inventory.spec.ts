import { expect, test, type Page } from "@playwright/test";

async function login(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email address").fill("owner@lunarae.example");
  await page.getByLabel("Password").fill("LunaraeDemo!2026");
  await page.getByRole("button", { name: "Sign in securely" }).click();
  await expect(page).toHaveURL(/\/$/);
}

test("owner filters, adjusts, thresholds, audits and exports inventory", async ({ page }) => {
  await login(page);
  await page.getByRole("link", { name: /Inventory/ }).click();
  await expect(page.getByRole("heading", { name: "SKU stock" })).toBeVisible();

  await page.getByLabel("Search").fill("E2E-INVENTORY-001");
  await page.getByRole("button", { name: "Apply" }).click();
  const row = page.getByRole("row").filter({ hasText: "E2E-INVENTORY-001" });
  await expect(row).toContainText("2");
  await row.getByRole("link", { name: "Manage" }).click();
  await expect(page).toHaveURL(/\/inventory\/[a-f0-9]{24}$/, { timeout: 30_000 });

  const balances = page.getByLabel("Trusted inventory balances");
  await expect(balances).toContainText("Available2", { timeout: 30_000 });
  await page.getByLabel("Quantity delta").fill("3");
  await page.getByLabel("Reason", { exact: true }).first().fill("Verified receipt of three showroom units.");
  await page.getByRole("button", { name: "Record adjustment" }).click();
  await expect(page.getByText("Stock adjustment recorded in the immutable ledger.")).toBeVisible();
  await expect(balances).toContainText("Available5");

  await page.getByLabel("Low-stock threshold").fill("4");
  await page.getByLabel("Reason", { exact: true }).nth(1).fill("Raised reorder point after demand review.");
  await page.getByRole("button", { name: "Save threshold" }).click();
  await expect(page.getByText("Low-stock threshold recorded in the immutable ledger.")).toBeVisible();
  await expect(page.getByRole("table")).toContainText("Verified receipt of three showroom units.");
  await expect(page.getByRole("table")).toContainText("threshold 4");

  await page.getByRole("link", { name: "Back to inventory" }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^inventory-\d{4}-\d{2}-\d{2}\.csv$/);
});
