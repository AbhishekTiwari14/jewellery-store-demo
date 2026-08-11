import { adminReportSchema, type AdminAutomationStatus, type AdminReport, type AdminReportList } from "@jewellery/contracts";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AdminReportDetailPage } from "./admin-report-detail";
import { AdminReportListPage } from "./admin-report-list";

vi.mock("../protected-admin-shell", () => ({ useAdminSession: () => ({ brand: { id: "brand", name: "Fixture Jewellery" }, expiresAt: "2026-08-20T00:00:00.000Z", permissions: ["reports.view", "reports.generate"], user: { email: "owner@example.test", id: "owner", name: "Owner", role: "owner" } }) }));

function report(version = 1): AdminReport {
  return adminReportSchema.parse({
    createdAt: "2026-08-11T00:00:00.000Z", errorMessage: null, generatedAt: "2026-08-11T00:00:00.000Z", id: "507f1f77bcf86cd799439099", period: { from: "2026-08-03", to: "2026-08-09" }, status: "ready", type: "weekly", updatedAt: "2026-08-11T00:00:00.000Z", version,
    snapshot: {
      comparisons: [{ changePercent: 100, definition: "Paid orders.", key: "orders", label: "Orders", previousValue: 1, unit: "count", value: 2 }],
      executiveSummary: "Two paid orders generated INR 2500.00 from ten consented sessions.",
      funnel: [{ count: 10, definition: "Consented sessions.", key: "sessions", label: "Sessions", ratePercent: 100 }],
      insights: [{ comparisonPeriod: { current: { from: "2026-08-03", to: "2026-08-09" }, previous: { from: "2026-07-27", to: "2026-08-02" } }, confidence: { basis: "One hundred views support the rule.", level: "high", score: .9 }, generatedAt: "2026-08-11T00:00:00.000Z", id: "507f1f77bcf86cd799439088", insightKey: "high_views_low_cart:p1", observation: "Moon Ring has high views but low cart intent.", priority: "high", ruleId: "high_views_low_cart", status: "active", subject: { id: "p1", label: "Moon Ring", type: "product" }, suggestedExperiments: ["Test clearer sizing guidance."], supportingNumbers: [{ key: "views", label: "Views", unit: "count", value: 100 }], title: "High interest is not reaching cart" }],
      inventoryRisks: [{ available: 0, id: "i1", label: "Moon Ring · Small", lowStockThreshold: 2, risk: "out_of_stock", sku: "MOON-S" }],
      kpis: [{ definition: "Paid orders.", key: "orders", label: "Orders", unit: "count", value: 2 }], previousPeriod: { from: "2026-07-27", to: "2026-08-02" },
      products: [{ cartAdds: 2, checkouts: 1, key: "p1", label: "Moon Ring", orders: 2, revenuePaise: 250_000, sessions: 0, views: 100 }], sources: [], timezone: "Asia/Kolkata",
    },
  });
}

function list(value = report()): AdminReportList {
  return { items: [{ createdAt: value.createdAt, errorMessage: value.errorMessage, executiveSummary: value.snapshot?.executiveSummary ?? null, generatedAt: value.generatedAt, id: value.id, period: value.period, status: value.status, timezone: value.snapshot?.timezone ?? null, type: value.type, updatedAt: value.updatedAt, version: value.version }], page: 1, pageSize: 20, totalItems: 1, totalPages: 1 };
}

const automation: AdminAutomationStatus = { enabled: true, lastRun: { completedAt: "2026-08-11T12:01:00.000Z", errors: [], result: { brandId: "brand", localDate: "2026-08-11", reports: [{ reportId: "507f1f77bcf86cd799439099", status: "sent", type: "daily" }], rollupDay: "2026-08-10", rollupGenerated: true, status: "completed", timezone: "Asia/Kolkata" }, runKey: "2026-08-11", startedAt: "2026-08-11T12:00:00.000Z", status: "completed" }, recipientsConfigured: 2, schedule: "0 12 * * *", timezone: "Asia/Kolkata" };

describe("admin report pages", () => {
  it("lists stable snapshots and lets an owner generate a canonical report", async () => {
    const load = vi.fn().mockResolvedValue(list()); const generate = vi.fn().mockResolvedValue(report()); const user = userEvent.setup();
    render(<AdminReportListPage generate={generate} load={load} loadAutomation={async () => automation} />);
    expect(await screen.findByText(/Two paid orders generated/)).toBeInTheDocument();
    expect(screen.getByText("Active at 0 12 * * * UTC")).toBeInTheDocument();
    expect(screen.getByText("daily: sent")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Generate snapshot" }));
    expect(generate).toHaveBeenCalledWith(expect.objectContaining({ type: "weekly" }));
    expect(await screen.findByText("weekly report is ready at version 1.")).toBeInTheDocument();
  });

  it("renders every snapshot section, emails the report, and regenerates the snapshot", async () => {
    const regenerate = vi.fn().mockResolvedValue(report(2)); const deliver = vi.fn().mockResolvedValue({ failedCount: 0, items: [{ attemptedAt: "2026-08-11T00:00:00.000Z", attemptNumber: 1, errorCode: null, id: "delivery-1", kind: "initial", provider: "test", providerMessageId: "provider-1", recipientHash: "abcdef123456", sentAt: "2026-08-11T00:00:00.000Z", status: "sent" }], sentCount: 1, skippedCount: 0 }); const user = userEvent.setup();
    render(<AdminReportDetailPage deliver={deliver} load={async () => report()} loadDeliveries={async () => ({ items: [] })} regenerate={regenerate} reportId="507f1f77bcf86cd799439099" />);
    expect(await screen.findByRole("heading", { name: /Two paid orders generated/ })).toBeInTheDocument();
    expect(screen.getByText("Moon Ring · Small")).toBeInTheDocument();
    expect(screen.getByText("High interest is not reaching cart")).toBeInTheDocument();
    expect(screen.getByText(/PDF output is rendered from this immutable snapshot/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Email report" }));
    expect(deliver).toHaveBeenCalledWith("507f1f77bcf86cd799439099", expect.stringMatching(/^report-/), false);
    expect(await screen.findByText("1 report email sent.")).toBeInTheDocument();
    expect(screen.getByText("provider-1")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Regenerate snapshot" }));
    expect(regenerate).toHaveBeenCalledWith("507f1f77bcf86cd799439099");
    expect(await screen.findByText("Snapshot regenerated as version 2.")).toBeInTheDocument();
  });
});
