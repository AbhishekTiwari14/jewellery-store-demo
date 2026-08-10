import { expect, test, type Page } from "@playwright/test";

const owner = { email: "owner@lunarae.example", password: "LunaraeDemo!2026" };
const marketing = { email: "marketing@lunarae.example", password: "MarketingDemo!2026" };

async function login(page: Page, credentials: typeof owner): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(credentials.email);
  await page.getByLabel("Password").fill(credentials.password);
  await page.getByRole("button", { name: "Sign in securely" }).click();
  await expect(page).toHaveURL(/\/$/);
}

test("marketing can access discounts and content but not private settings", async ({ page }) => {
  await login(page, marketing);
  const navigation = page.getByRole("navigation", { name: "Admin navigation" });
  await navigation.getByText("Discounts").click();
  await expect(page.getByRole("heading", { name: "Discounts" })).toBeVisible();
  await expect(page.getByText("WELCOME10").first()).toBeVisible();
  await navigation.getByText("Storefront content").click();
  await expect(page.getByRole("heading", { name: "Storefront content" })).toBeVisible();
  await expect(
    navigation.locator(".navigation-preview").filter({ hasText: "Settings" }),
  ).toHaveAttribute("aria-disabled", "true");
});

test("owner can view protected timezone and report recipients", async ({ page }) => {
  await login(page, owner);
  await page.getByRole("navigation", { name: "Admin navigation" }).getByText("Settings").click();
  await expect(page.getByRole("heading", { name: "Business settings" })).toBeVisible();
  await expect(page.getByLabel("Timezone")).toHaveValue("Asia/Kolkata");
  await expect(page.getByLabel("Report recipients, one per line")).toHaveValue(
    "owner@lunarae.example",
  );
});
