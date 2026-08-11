import type { DemoSimulationResult } from "@jewellery/contracts";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { DemoControlCentre } from "./demo-control-centre";

vi.mock("../protected-admin-shell", () => ({
  useAdminSession: () => ({ brand: { id: "brand", name: "Fixture Jewellery" }, expiresAt: "2026-08-20T00:00:00.000Z", permissions: ["demo.manage"], user: { email: "owner@example.test", id: "owner", name: "Owner", role: "owner" } }),
}));

const result: DemoSimulationResult = {
  counts: { carts: 10, checkouts: 7, failures: 1, purchases: 5, refunds: 0, repeatCustomers: 1, views: 35, visitors: 24 },
  from: "2026-08-01", inventoryRiskItems: 0, reportIds: ["507f1f77bcf86cd799439099"], runId: "507f1f77bcf86cd799439098",
  scenario: "healthy_store", seed: "stable-seed", semanticChecksum: "a".repeat(64), to: "2026-08-01",
};

describe("DemoControlCentre", () => {
  it("runs a selected deterministic scenario and displays source counts", async () => {
    const run = vi.fn().mockResolvedValue(result); const user = userEvent.setup();
    render(<DemoControlCentre load={async () => ({ demoMode: true, latestRun: null })} run={run} />);
    await screen.findByText("No simulated data");
    await user.click(screen.getByRole("button", { name: /Run scenario/i }));
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ scenario: "healthy_store", seed: "lunar-demo-2026" }));
    expect(await screen.findByText(/created 24 visitors and 5 purchase outcomes/i)).toBeInTheDocument();
    expect(screen.getByText("a".repeat(64))).toBeInTheDocument();
  });

  it("requires the exact typed phrase before selective reset", async () => {
    const reset = vi.fn().mockResolvedValue({ analyticsEventsDeleted: 10, cartsDeleted: 2, customersDeleted: 2, inventoryAdjustmentsReversed: 1, ordersDeleted: 1, runsReset: 1 });
    const user = userEvent.setup();
    render(<DemoControlCentre load={async () => ({ demoMode: true, latestRun: result })} reset={reset} />);
    const button = await screen.findByRole("button", { name: "Reset demo data" });
    expect(button).toBeDisabled();
    await user.type(screen.getByLabelText(/Type RESET DEMO DATA/i), "RESET DEMO DATA");
    expect(button).toBeEnabled(); await user.click(button);
    expect(reset).toHaveBeenCalledWith({ confirmation: "RESET DEMO DATA" });
    expect(await screen.findByText(/normal and seeded records were left untouched/i)).toBeInTheDocument();
  });
});
