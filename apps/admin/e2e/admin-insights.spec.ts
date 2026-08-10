import { expect, test } from "@playwright/test";
import type { AdminInsight } from "@jewellery/contracts";

const owner = { email: "owner@lunarae.example", password: "LunaraeDemo!2026" };
const insight: AdminInsight = {
  comparisonPeriod: { current: { from: "2026-08-01", to: "2026-08-07" }, previous: { from: "2026-07-25", to: "2026-07-31" } },
  confidence: { basis: "One hundred product views underpin this deterministic rule.", level: "high", score: 0.9 }, generatedAt: "2026-08-08T00:00:00.000Z",
  id: "507f1f77bcf86cd799439099", insightKey: "high_views_low_cart:p1", observation: "Moon Ring attracts attention but rarely progresses to cart.",
  priority: "high", ruleId: "high_views_low_cart", status: "active", subject: { id: "p1", label: "Moon Ring", type: "product" },
  suggestedExperiments: ["Test clearer sizing content.", "Test a stronger variant-aware cart action."],
  supportingNumbers: [{ key: "views", label: "Product views", unit: "count", value: 100 }, { key: "cart_rate", label: "View-to-cart rate", unit: "percent", value: 2 }],
  title: "High interest is not reaching cart",
};

test("owner generates and triages explainable business insights", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(owner.email);
  await page.getByLabel("Password").fill(owner.password);
  await page.getByRole("button", { name: "Sign in securely" }).click();
  await expect(page).toHaveURL(/\/$/);

  let currentInsight = insight;
  await page.route("**/api/v1/admin/insights?**", async (route) => {
    await route.fulfill({ body: JSON.stringify({ data: { items: [currentInsight], page: 1, pageSize: 20, totalItems: 1, totalPages: 1 }, success: true }), contentType: "application/json", status: 200 });
  });
  await page.route("**/api/v1/admin/insights/generate", async (route) => {
    await route.fulfill({ body: JSON.stringify({ data: { generated: [currentInsight], generatedCount: 1 }, success: true }), contentType: "application/json", status: 200 });
  });
  await page.route("**/api/v1/admin/insights/*/status", async (route) => {
    currentInsight = { ...currentInsight, status: "resolved" };
    await route.fulfill({ body: JSON.stringify({ data: currentInsight, success: true }), contentType: "application/json", status: 200 });
  });

  await page.goto("/insights");
  await expect(page.getByRole("heading", { name: "Insight inbox" })).toBeVisible();
  await expect(page.getByText("No LLM is used.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "High interest is not reaching cart" })).toBeVisible();
  await expect(page.getByText("2.00%", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Run insight rules" }).click();
  await expect(page.getByText("1 explainable insight generated.")).toBeVisible();
  await page.getByRole("button", { name: "Mark resolved" }).click();
  await expect(page.getByText("Insight marked resolved.")).toBeVisible();
});
