import { adminInsightSchema, type AdminInsight, type AdminInsightList } from "@jewellery/contracts";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AdminInsightInbox } from "./admin-insight-inbox";

vi.mock("../protected-admin-shell", () => ({
  useAdminSession: () => ({ brand: { id: "brand", name: "Fixture Jewellery" }, expiresAt: "2026-08-20T00:00:00.000Z", permissions: ["analytics.view"], user: { email: "owner@example.test", id: "owner", name: "Owner", role: "owner" } }),
}));

function insight(status: AdminInsight["status"] = "active"): AdminInsight {
  return adminInsightSchema.parse({
    comparisonPeriod: { current: { from: "2026-08-01", to: "2026-08-07" }, previous: { from: "2026-07-25", to: "2026-07-31" } },
    confidence: { basis: "One hundred product views underpin this deterministic rule.", level: "high", score: 0.9 },
    generatedAt: "2026-08-08T00:00:00.000Z", id: "507f1f77bcf86cd799439011", insightKey: "high_views_low_cart:p1",
    observation: "Moon Ring attracts attention but rarely progresses to cart.", priority: "high", ruleId: "high_views_low_cart", status,
    subject: { id: "p1", label: "Moon Ring", type: "product" }, suggestedExperiments: ["Test clearer sizing content.", "Test a stronger cart action."],
    supportingNumbers: [{ key: "views", label: "Product views", unit: "count", value: 100 }, { key: "cart_rate", label: "View-to-cart rate", unit: "percent", value: 2 }],
    title: "High interest is not reaching cart",
  });
}

function list(item = insight()): AdminInsightList {
  return { items: [item], page: 1, pageSize: 20, totalItems: 1, totalPages: 1 };
}

describe("AdminInsightInbox", () => {
  it("renders rule evidence, comparison, confidence and experiments", async () => {
    render(<AdminInsightInbox load={async () => list()} />);
    expect(await screen.findByRole("heading", { name: "High interest is not reaching cart" })).toBeInTheDocument();
    expect(screen.getByText("100", { exact: true })).toBeInTheDocument();
    expect(screen.getByText("2.00%", { exact: true })).toBeInTheDocument();
    expect(screen.getByText(/One hundred product views/)).toBeInTheDocument();
    expect(screen.getByText("Test clearer sizing content.")).toBeInTheDocument();
    expect(screen.getByText(/No LLM is used/)).toBeInTheDocument();
  });

  it("generates rules and changes inbox state", async () => {
    const load = vi.fn().mockResolvedValue(list());
    const generate = vi.fn().mockResolvedValue({ generated: [insight()], generatedCount: 1 });
    const updateStatus = vi.fn().mockResolvedValue(insight("resolved"));
    const user = userEvent.setup();
    render(<AdminInsightInbox generate={generate} load={load} updateStatus={updateStatus} />);
    await screen.findByText("Moon Ring");
    await user.click(screen.getByRole("button", { name: "Run insight rules" }));
    expect(await screen.findByText("1 explainable insight generated.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Mark resolved" }));
    expect(updateStatus).toHaveBeenCalledWith("507f1f77bcf86cd799439011", "resolved");
    expect(await screen.findByText("Insight marked resolved.")).toBeInTheDocument();
  });
});
