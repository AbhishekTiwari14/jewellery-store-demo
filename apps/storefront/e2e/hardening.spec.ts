import { expect, test } from "@playwright/test";

test("public storefront exposes accessible landmarks and remains responsive", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.getByRole("contentinfo")).toBeVisible();
  await expect(page.getByText(/demonstration store/i).first()).toBeVisible();
  const menu = page.getByRole("button", { name: "Open navigation" });
  await menu.focus();
  await expect(menu).toBeFocused();
  await menu.press("Enter");
  await expect(page.getByRole("navigation", { name: "Mobile navigation" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("API emits baseline security headers without exposing implementation details", async ({ request }) => {
  const response = await request.get("http://127.0.0.1:4010/api/v1/health");
  expect(response.ok()).toBe(true);
  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
  expect(response.headers()["x-powered-by"]).toBeUndefined();
  expect(response.headers()["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/i);
});
