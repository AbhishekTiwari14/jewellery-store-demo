import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { OrderPrintView } from "./order-print-view";

const mocks = vi.hoisted(() => ({ getAdminOrder: vi.fn() }));
vi.mock("../../lib/admin-api-client", () => ({ getAdminOrder: mocks.getAdminOrder }));

const order = {
  actions: { fulfilmentTransitions: ["processing"], orderTransitions: ["cancelled"] },
  cancelledAt: null, createdAt: "2026-08-10T08:00:00.000Z", currency: "INR",
  customer: { email: "customer@example.test", name: "Test Customer", phone: "+919876543210" },
  customerEmail: "customer@example.test", customerName: "Test Customer", discountCode: null, discountPaise: 0,
  fulfilmentStatus: "unfulfilled", itemCount: 1,
  items: [{ imageUrl: null, inventoryItemId: "65a000000000000000000001", lineTotalPaise: 250000,
    productName: "Snapshot Ring", quantity: 1, sku: "RING-001", unitPricePaise: 250000, variantTitle: "Gold" }],
  orderId: "65a000000000000000000002", orderNumber: "ORD-PRINT-001", orderStatus: "confirmed",
  paymentProvider: "demo", paymentReference: "demo_001", paymentStatus: "paid", placedAt: "2026-08-10T08:01:00.000Z", refundedAt: null,
  shippingAddress: { city: "Mumbai", countryCode: "IN", line1: "1 Test Avenue", line2: null, postalCode: "400001", recipientName: "Test Customer", state: "Maharashtra" },
  shippingPaise: 0, subtotalPaise: 250000, taxPaise: 0, timeline: [], totalPaise: 250000,
};

describe("OrderPrintView", () => {
  beforeEach(() => mocks.getAdminOrder.mockResolvedValue(order));

  it("keeps prices out of the packing slip", async () => {
    render(<OrderPrintView documentType="packing-slip" orderId={order.orderId} />);
    expect(await screen.findByText("Packing slip")).toBeVisible();
    expect(screen.getByRole("table")).toHaveTextContent("Snapshot Ring");
    expect(screen.queryByRole("columnheader", { name: "Unit price" })).not.toBeInTheDocument();
    expect(screen.getByText(/Internal notes and prices are intentionally excluded/)).toBeVisible();
  });

  it("renders trusted snapshot totals on the invoice", async () => {
    render(<OrderPrintView documentType="invoice" orderId={order.orderId} />);
    expect(await screen.findByText("Invoice")).toBeVisible();
    expect(screen.getByRole("columnheader", { name: "Unit price" })).toBeVisible();
    expect(screen.getAllByText(/₹2,500/).length).toBeGreaterThan(0);
  });
});
