import { expect, test, type Page } from "@playwright/test";

const owner = { email: "owner@lunarae.example", password: "LunaraeDemo!2026" };
const marketing = { email: "marketing@lunarae.example", password: "MarketingDemo!2026" };
const viewer = { email: "viewer@lunarae.example", password: "LunaraeViewer!2026" };

async function login(page: Page, credentials = owner): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(credentials.email);
  await page.getByLabel("Password").fill(credentials.password);
  await page.getByRole("button", { name: "Sign in securely" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: /Good to see you/ })).toBeVisible();
}

async function mutateCurrentSession(page: Page, action: "expire" | "revoke"): Promise<number> {
  return page.evaluate(async (selectedAction) => {
    const response = await fetch(`http://127.0.0.1:4010/api/v1/__test__/admin/session/${selectedAction}`, {
      body: "{}",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });
    return response.status;
  }, action);
}

test("owner can login and logout", async ({ page }) => {
  await login(page);
  await page.getByLabel("Open account controls").click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
});

test("expired session returns to login", async ({ page }) => {
  await login(page);
  expect(await mutateCurrentSession(page, "expire")).toBe(200);
  await page.reload();
  await expect(page).toHaveURL(/\/login$/);
});

test("revoked session returns to login", async ({ page }) => {
  await login(page);
  expect(await mutateCurrentSession(page, "revoke")).toBe(200);
  await page.reload();
  await expect(page).toHaveURL(/\/login$/);
});

test("marketing session receives forbidden for owner session controls", async ({ page }) => {
  await login(page, marketing);
  await expect(page.getByRole("button", { name: "Revoke other sessions" })).toHaveCount(0);
  await expect(page.getByText("Order data is restricted").first()).toBeVisible();
  await expect(page.getByText("Inventory data is restricted").first()).toBeVisible();
  const status = await page.evaluate(async () => {
    const response = await fetch("http://127.0.0.1:4010/api/v1/admin/auth/sessions/revoke-others", {
      body: "{}",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });
    return response.status;
  });
  expect(status).toBe(403);
});

test("owner sees real operations, analytics values and responsive protected navigation", async ({ page }) => {
  await login(page);
  await expect(page.getByRole("heading", { name: "Recent orders" })).toBeVisible();
  await expect(page.getByText("ORD-E2E-OVERVIEW")).toBeVisible();
  await expect(page.getByText("Overview Customer")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open analytics" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("Overview");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  const navigation = page.getByRole("navigation", { name: "Admin navigation" });
  await expect(navigation.getByText("Overview")).toBeVisible();
  await expect(navigation.getByText("Orders")).toBeVisible();
  await page.getByRole("button", { name: "Close navigation" }).first().click();
});

test("public viewer can inspect operations but cannot mutate private owner controls", async ({ page }) => {
  await login(page, viewer);
  await expect(page.getByText("viewer", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Orders/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Inventory/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Analytics/ })).toBeVisible();
  await expect(page.locator(".navigation-preview").filter({ hasText: "Products" })).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByRole("button", { name: "Revoke other sessions" })).toHaveCount(0);
  const status = await page.evaluate(async () => (await fetch("http://127.0.0.1:4010/api/v1/admin/auth/sessions/revoke-others", { body: "{}", credentials: "include", headers: { "Content-Type": "application/json" }, method: "POST" })).status);
  expect(status).toBe(403);
});
