import { expect, test, type Page } from "@playwright/test";

async function login(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email address").fill("owner@lunarae.example");
  await page.getByLabel("Password").fill("LunaraeDemo!2026");
  await page.getByRole("button", { name: "Sign in securely" }).click();
  await expect(page).toHaveURL(/\/$/);
}

test("owner creates, publishes, previews and duplicates a catalogue product", async ({ page }) => {
  await login(page);

  await page.getByRole("link", { name: /Products/ }).click();
  await expect(page.getByRole("heading", { name: "Products" })).toBeVisible();
  await page.getByRole("link", { name: "New product" }).click();

  await page.getByLabel("Name").fill("E2E Celestial Ring");
  await page.getByLabel("Slug").fill("e2e-celestial-ring");
  await page.getByLabel("Short description").fill("A luminous demonstration ring.");
  await page.getByLabel("Full description").fill("A fictional premium ring created to verify catalogue management end to end.");
  await page.getByLabel("Image URL").fill("https://images.example.test/e2e-ring.jpg");
  await page.getByLabel("Alternative text").fill("Celestial ring on a neutral surface");
  await page.getByLabel("SKU").fill("E2E-RING-001");
  await page.getByLabel("Title", { exact: true }).fill("Standard");
  await page.getByLabel("material").fill("18k gold vermeil");
  await page.getByLabel("colour").fill("Gold");
  await page.getByLabel("Price (paise)", { exact: true }).fill("245000");
  await page.getByLabel("Weight (grams)").fill("4.5");
  await page.getByRole("button", { name: "Save product" }).click();

  await expect(page).toHaveURL(/\/catalogue\/products\/[a-f0-9]{24}$/);
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.locator(".editor-title").getByText("published", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Storefront preview" }).click();
  await expect(page).toHaveURL(/\/preview$/, { timeout: 30_000 });
  await expect(page.getByText(/Secure storefront preview/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "E2E Celestial Ring" })).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\/catalogue\/products\/[a-f0-9]{24}$/, { timeout: 30_000 });
  await page.getByRole("button", { name: "Duplicate" }).click();
  await expect(page.getByRole("heading", { name: "E2E Celestial Ring Copy" })).toBeVisible();
  await expect(page.locator(".editor-title").getByText("draft", { exact: true })).toBeVisible();
});
