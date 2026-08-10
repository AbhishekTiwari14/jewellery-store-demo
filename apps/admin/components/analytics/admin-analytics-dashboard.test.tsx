import { adminAnalyticsDashboardSchema, type AdminAnalyticsDashboard } from "@jewellery/contracts";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AdminAnalyticsDashboardPage } from "./admin-analytics-dashboard";

vi.mock("../protected-admin-shell", () => ({
  useAdminSession: () => ({
    brand: { id: "brand", name: "Fixture Jewellery" }, expiresAt: "2026-08-12T00:00:00.000Z",
    permissions: ["analytics.view", "analytics.backfill"],
    user: { email: "owner@example.test", id: "owner", name: "Owner", role: "owner" },
  }),
}));

function fixture(hasData = true): AdminAnalyticsDashboard {
  const metric = (key: string, value: number, unit: string) => ({ changePercent: 25, definition: `${key} fixture definition`, key, label: key.replaceAll("_", " "), previousValue: value / 2, unit, value });
  return adminAnalyticsDashboardSchema.parse({
    breakdowns: {
      collections: [{ cartAdds: 0, key: "c1", label: "Moonlight", orders: 0, revenuePaise: 0, sessions: 0, views: 3 }],
      devices: [{ cartAdds: 0, key: "mobile", label: "mobile", orders: 0, revenuePaise: 0, sessions: 8, views: 0 }],
      products: [{ cartAdds: 2, key: "p1", label: "Moon Ring", orders: 1, revenuePaise: 150_000, sessions: 0, views: 5 }],
      sources: [{ cartAdds: 0, key: "direct", label: "direct", orders: 0, revenuePaise: 0, sessions: 10, views: 0 }],
    },
    daily: [{ cartAdds: 2, checkouts: 1, day: "2026-08-10", orders: 1, revenuePaise: 150_000, sessions: 10, views: 14 }],
    funnel: [
      { count: 10, definition: "sessions", key: "sessions", label: "Sessions", ratePercent: 100 },
      { count: 5, definition: "views", key: "product_views", label: "Product views", ratePercent: 50 },
      { count: 2, definition: "cart", key: "cart_adds", label: "Cart additions", ratePercent: 20 },
      { count: 1, definition: "checkout", key: "checkouts", label: "Checkouts", ratePercent: 10 },
      { count: 1, definition: "orders", key: "orders", label: "Paid orders", ratePercent: 10 },
    ],
    generatedAt: "2026-08-10T12:00:00.000Z",
    hasData,
    metrics: [metric("sessions", 10, "count"), metric("views", 14, "count"), metric("cart_adds", 2, "count"), metric("checkouts", 1, "count"), metric("orders", 1, "count"), metric("revenue_paise", 150_000, "currency_paise"), metric("aov_paise", 150_000, "currency_paise"), metric("conversion_percent", 10, "percent")],
    previousRange: { from: "2026-07-12", to: "2026-08-09" }, range: { from: "2026-08-10", to: "2026-08-10" }, timezone: "Asia/Kolkata",
  });
}

describe("AdminAnalyticsDashboardPage", () => {
  it("renders real metrics, comparisons, definitions, funnel and breakdowns", async () => {
    render(<AdminAnalyticsDashboardPage load={async () => fixture()} />);
    expect(await screen.findByText("Moon Ring")).toBeInTheDocument();
    expect(screen.getAllByText("₹1,500.00", { exact: true }).length).toBeGreaterThan(0);
    expect(screen.getAllByText("+25.00% vs previous period")).toHaveLength(8);
    expect(screen.getAllByRole("button", { name: /sessions definition/i }).length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "Commerce funnel" })).toBeInTheDocument();
  });

  it("runs restricted backfill and refreshes the dashboard", async () => {
    const load = vi.fn().mockResolvedValue(fixture());
    const backfill = vi.fn().mockResolvedValue({ daysProcessed: 1, from: "2026-08-10", to: "2026-08-10" });
    const user = userEvent.setup();
    render(<AdminAnalyticsDashboardPage backfill={backfill} load={load} />);
    await screen.findByText("Moon Ring");
    await user.click(screen.getByRole("button", { name: "Rebuild range" }));
    expect(await screen.findByText("1 day rebuilt idempotently.")).toBeInTheDocument();
    expect(backfill).toHaveBeenCalledOnce();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("shows the explicit empty state without fabricating activity", async () => {
    const empty = fixture(false);
    render(<AdminAnalyticsDashboardPage load={async () => empty} />);
    expect(await screen.findByRole("heading", { name: "No analytics for this period" })).toBeInTheDocument();
  });
});
