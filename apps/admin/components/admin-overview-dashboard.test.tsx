import { adminOverviewSchema, type AdminOverview } from "@jewellery/contracts";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import {
  AdminOverviewDashboard,
  type AdminOverviewLoader,
} from "./admin-overview-dashboard";

vi.mock("./protected-admin-shell", () => ({
  useAdminSession: () => ({
    brand: { id: "brand-id", name: "Test Jewellery" },
    expiresAt: "2026-08-11T10:00:00.000Z",
    permissions: ["admin.dashboard.view", "orders.view", "inventory.view"],
    user: {
      email: "owner@example.test",
      id: "user-id",
      name: "Test Owner",
      role: "owner",
    },
  }),
}));

function overview(overrides: Partial<AdminOverview> = {}): AdminOverview {
  return adminOverviewSchema.parse({
    analytics: {
      metrics: [
        "product_engagement",
        "returning_customer_rate",
        "storefront_conversion",
      ],
      status: "planned",
    },
    generatedAt: "2026-08-10T10:00:00.000Z",
    inventory: {
      access: "granted",
      alerts: [],
      availableUnits: 10,
      lowStockItems: 0,
      outOfStockItems: 0,
      reservedUnits: 0,
      totalItems: 4,
    },
    orders: {
      access: "granted",
      awaitingFulfilment: 0,
      paidOrderValuePaise: 0,
      paymentAttention: 0,
      recentOrders: [],
      totalOrders: 0,
    },
    ...overrides,
  });
}

describe("AdminOverviewDashboard", () => {
  it("shows an accessible loading state", () => {
    const loadOverview = () => new Promise<AdminOverview>(() => undefined);
    render(<AdminOverviewDashboard loadOverview={loadOverview} />);

    expect(screen.getByLabelText("Loading operational overview")).toHaveAttribute(
      "aria-busy",
      "true",
    );
  });

  it("shows empty states and labels future analytics without fabricated values", async () => {
    render(<AdminOverviewDashboard loadOverview={async () => overview()} />);

    expect(await screen.findByText("No orders yet")).toBeInTheDocument();
    expect(screen.getByText("Stock levels look considered")).toBeInTheDocument();
    expect(screen.getAllByText("Not active yet")).toHaveLength(3);
    expect(screen.queryByText("0%", { exact: true })).not.toBeInTheDocument();
  });

  it("shows permission states without operational tables", async () => {
    render(
      <AdminOverviewDashboard
        loadOverview={async () =>
          overview({
            inventory: { access: "forbidden" },
            orders: { access: "forbidden" },
          })
        }
      />,
    );

    expect(await screen.findAllByText("Order data is restricted")).toHaveLength(2);
    expect(screen.getAllByText("Inventory data is restricted")).toHaveLength(2);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("recovers from an error when the operator retries", async () => {
    const loadOverview = vi
      .fn<AdminOverviewLoader>()
      .mockRejectedValueOnce(new Error("Overview service unavailable."))
      .mockResolvedValueOnce(overview());
    const user = userEvent.setup();
    render(<AdminOverviewDashboard loadOverview={loadOverview} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Overview service unavailable.",
    );
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(loadOverview).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("No orders yet")).toBeInTheDocument();
  });
});
