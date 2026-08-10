import { expect, test } from "@playwright/test";

const owner = { email: "owner@lunarae.example", password: "LunaraeDemo!2026" };

const dashboard = {
  breakdowns: {
    collections: [{ cartAdds: 0, key: "c1", label: "Moonlight", orders: 0, revenuePaise: 0, sessions: 0, views: 4 }],
    devices: [{ cartAdds: 0, key: "mobile", label: "mobile", orders: 0, revenuePaise: 0, sessions: 8, views: 0 }],
    products: [{ cartAdds: 2, key: "p1", label: "Moon Ring", orders: 1, revenuePaise: 150000, sessions: 0, views: 5 }],
    sources: [{ cartAdds: 0, key: "instagram", label: "instagram", orders: 0, revenuePaise: 0, sessions: 7, views: 0 }],
  },
  daily: [{ cartAdds: 2, checkouts: 1, day: "2026-08-10", orders: 1, revenuePaise: 150000, sessions: 10, views: 14 }],
  funnel: [
    { count: 10, definition: "Unique sessions", key: "sessions", label: "Sessions", ratePercent: 100 },
    { count: 5, definition: "Product views", key: "product_views", label: "Product views", ratePercent: 50 },
    { count: 2, definition: "Cart additions", key: "cart_adds", label: "Cart additions", ratePercent: 20 },
    { count: 1, definition: "Checkout starts", key: "checkouts", label: "Checkouts", ratePercent: 10 },
    { count: 1, definition: "Paid orders", key: "orders", label: "Paid orders", ratePercent: 10 },
  ],
  generatedAt: "2026-08-10T12:00:00.000Z", hasData: true,
  metrics: ["sessions", "views", "cart_adds", "checkouts", "orders", "revenue_paise", "aov_paise", "conversion_percent"].map((key) => ({ changePercent: 25, definition: `${key} definition`, key, label: key.replaceAll("_", " "), previousValue: 5, unit: key.includes("paise") ? "currency_paise" : key.includes("percent") ? "percent" : "count", value: key.includes("paise") ? 150000 : key === "conversion_percent" ? 10 : 10 })),
  previousRange: { from: "2026-07-11", to: "2026-08-09" }, range: { from: "2026-08-10", to: "2026-08-10" }, timezone: "Asia/Kolkata",
};

test("owner filters analytics, reads definitions and rebuilds a range", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(owner.email);
  await page.getByLabel("Password").fill(owner.password);
  await page.getByRole("button", { name: "Sign in securely" }).click();
  await expect(page).toHaveURL(/\/$/);

  let dashboardRequests = 0;
  await page.route("**/api/v1/admin/analytics?**", async (route) => {
    dashboardRequests += 1;
    await route.fulfill({ body: JSON.stringify({ data: dashboard, success: true }), contentType: "application/json", status: 200 });
  });
  await page.route("**/api/v1/admin/analytics/backfill", async (route) => {
    await route.fulfill({ body: JSON.stringify({ data: { daysProcessed: 1, from: "2026-08-10", to: "2026-08-10" }, success: true }), contentType: "application/json", status: 200 });
  });
  await page.goto("/analytics");
  await expect(page.getByRole("heading", { name: "Analytics", exact: true })).toBeVisible();
  await expect(page.getByText("Moon Ring")).toBeVisible();
  await expect(page.getByRole("button", { name: "sessions definition: sessions definition", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Commerce funnel" })).toBeVisible();

  await page.getByLabel("From", { exact: true }).fill("2026-08-10");
  await page.getByLabel("To", { exact: true }).fill("2026-08-10");
  await page.getByRole("button", { name: "Apply dates" }).click();
  await expect.poll(() => dashboardRequests).toBeGreaterThan(1);
  await page.getByRole("button", { name: "Rebuild range" }).click();
  await expect(page.getByText("1 day rebuilt idempotently.")).toBeVisible();
});
