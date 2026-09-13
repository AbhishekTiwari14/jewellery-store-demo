import type { AdminReport } from "@jewellery/contracts";
import { expect, test } from "@playwright/test";

const owner = { email: "owner@lunarae.example", password: "LunaraeDemo!2026" };
const reportId = "507f1f77bcf86cd799439099";
const report: AdminReport = {
  createdAt: "2026-08-11T00:00:00.000Z", errorMessage: null, generatedAt: "2026-08-11T00:00:00.000Z", id: reportId,
  period: { from: "2026-08-03", to: "2026-08-09" }, status: "ready", type: "weekly", updatedAt: "2026-08-11T00:00:00.000Z", version: 1,
  snapshot: { comparisons: [], executiveSummary: "Two paid orders generated INR 2500.00 from ten consented sessions.", funnel: [], insights: [], inventoryRisks: [{ available: 0, id: "i1", label: "Moon Ring · Small", lowStockThreshold: 2, risk: "out_of_stock", sku: "MOON-S" }], kpis: [], previousPeriod: { from: "2026-07-27", to: "2026-08-02" }, products: [], sources: [], timezone: "Asia/Kolkata" },
};

test("owner generates, opens and regenerates a stable report snapshot", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(owner.email);
  await page.getByLabel("Password").fill(owner.password);
  await page.getByRole("button", { name: "Sign in securely" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.route("**/api/v1/admin/reports?**", async (route) => route.fulfill({ body: JSON.stringify({ data: { items: [{ createdAt: report.createdAt, errorMessage: null, executiveSummary: report.snapshot?.executiveSummary, generatedAt: report.generatedAt, id: report.id, period: report.period, status: report.status, timezone: report.snapshot?.timezone, type: report.type, updatedAt: report.updatedAt, version: report.version }], page: 1, pageSize: 20, totalItems: 1, totalPages: 1 }, success: true }), contentType: "application/json", status: 200 }));
  await page.route("**/api/v1/admin/automation/status", async (route) => route.fulfill({ body: JSON.stringify({ data: { enabled: true, lastRun: null, recipientsConfigured: 1, schedule: "0 12 * * *", timezone: "Asia/Kolkata" }, success: true }), contentType: "application/json", status: 200 }));
  await page.route("**/api/v1/admin/reports/generate", async (route) => route.fulfill({ body: JSON.stringify({ data: report, success: true }), contentType: "application/json", status: 200 }));
  await page.route(`**/api/v1/admin/reports/${reportId}/regenerate`, async (route) => route.fulfill({ body: JSON.stringify({ data: { ...report, version: 2 }, success: true }), contentType: "application/json", status: 200 }));
  await page.route(`**/api/v1/admin/reports/${reportId}/deliveries`, async (route) => route.fulfill({ body: JSON.stringify({ data: { items: [] }, success: true }), contentType: "application/json", status: 200 }));
  await page.route(`**/api/v1/admin/reports/${reportId}`, async (route) => route.fulfill({ body: JSON.stringify({ data: report, success: true }), contentType: "application/json", status: 200 }));
  await page.goto("/reports");
  await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible();
  await expect(page.getByText(/Two paid orders generated/)).toBeVisible();
  await page.getByRole("button", { name: "Generate snapshot" }).click();
  await expect(page.getByText("weekly report is ready at version 1.")).toBeVisible();
  await page.getByRole("link", { name: "Open" }).click();
  await expect(page).toHaveURL(new RegExp(`/reports/${reportId}$`), { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: /Two paid orders generated/ })).toBeVisible();
  await expect(page.getByText("Moon Ring · Small")).toBeVisible();
  await page.getByRole("button", { name: "Regenerate snapshot" }).click();
  await expect(page.getByText("Snapshot regenerated as version 2.")).toBeVisible();
});
