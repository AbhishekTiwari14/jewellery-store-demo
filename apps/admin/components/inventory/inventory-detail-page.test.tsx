import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { InventoryDetailPage } from "./inventory-detail-page";

const mocks = vi.hoisted(() => ({
  adjustAdminInventory: vi.fn(),
  getAdminInventoryItem: vi.fn(),
  listAdminInventoryMovements: vi.fn(),
  permissions: ["inventory.view"] as string[],
  setAdminInventoryThreshold: vi.fn(),
}));

vi.mock("../../lib/admin-api-client", () => ({
  adjustAdminInventory: mocks.adjustAdminInventory,
  getAdminInventoryItem: mocks.getAdminInventoryItem,
  listAdminInventoryMovements: mocks.listAdminInventoryMovements,
  setAdminInventoryThreshold: mocks.setAdminInventoryThreshold,
}));
vi.mock("../protected-admin-shell", () => ({
  useAdminSession: () => ({ permissions: mocks.permissions }),
}));

describe("InventoryDetailPage", () => {
  beforeEach(() => {
    mocks.permissions = ["inventory.view"];
    mocks.getAdminInventoryItem.mockResolvedValue({
      available: 3,
      inventoryItemId: "65a000000000000000000001",
      lowStockThreshold: 2,
      onHand: 5,
      productName: "Test Ring",
      productSlug: "test-ring",
      reserved: 2,
      sku: "TEST-RING-001",
      stockStatus: "in_stock",
      updatedAt: "2026-08-10T10:00:00.000Z",
      variantTitle: "Gold",
    });
    mocks.listAdminInventoryMovements.mockResolvedValue({
      items: [],
      pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
    });
  });

  it("shows derived balances and a read-only permission state", async () => {
    render(<InventoryDetailPage inventoryItemId="65a000000000000000000001" />);

    expect(await screen.findByRole("heading", { name: "TEST-RING-001" })).toBeVisible();
    expect(screen.getByLabelText("Trusted inventory balances")).toHaveTextContent("Available3");
    expect(screen.getByText("Adjustments are restricted")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Record adjustment" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Movement history" })).toBeVisible();
  });
});
