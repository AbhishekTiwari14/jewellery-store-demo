import { reportSnapshotSchema } from "@jewellery/contracts";
import { describe, expect, it } from "vitest";

import { ReportPdfRenderer } from "./report-pdf-renderer.js";
import { REPORT_PDF_SECTION_IDS, reportPdfStructure, type ReportPdfData } from "./report-pdf-structure.js";

const data: ReportPdfData = {
  brand: { contactEmail: "reports@example.test", legalName: "Fixture Jewellery Private Limited", name: "Fixture Jewellery", reportRecipients: ["owner@example.test"], tagline: "Jewellery, considered.", theme: { accentColour: "#b08d57", backgroundColour: "#f7f2ec", primaryColour: "#2f2421", textColour: "#241d1a" } },
  generatedAt: "2026-08-11T12:00:00.000Z",
  period: { from: "2026-08-03", to: "2026-08-09" },
  snapshot: reportSnapshotSchema.parse({
    comparisons: [{ changePercent: 100, definition: "Paid orders.", key: "orders", label: "Orders", previousValue: 1, unit: "count", value: 2 }], executiveSummary: "Two paid orders were captured from ten consented sessions.",
    funnel: [{ count: 10, definition: "Consented sessions.", key: "sessions", label: "Sessions", ratePercent: 100 }], insights: [],
    inventoryRisks: [{ available: 0, id: "inventory-1", label: "Moon Ring · Small", lowStockThreshold: 2, risk: "out_of_stock", sku: "MOON-S" }],
    kpis: [{ definition: "Paid orders.", key: "orders", label: "Orders", unit: "count", value: 2 }], previousPeriod: { from: "2026-07-27", to: "2026-08-02" },
    products: [{ cartAdds: 2, checkouts: 1, key: "product-1", label: "Moon Ring", orders: 2, revenuePaise: 250_000, sessions: 5, views: 10 }],
    sources: [{ cartAdds: 2, checkouts: 1, key: "direct", label: "Direct", orders: 2, revenuePaise: 250_000, sessions: 10, views: 10 }], timezone: "Asia/Kolkata",
  }),
  type: "weekly",
  version: 3,
};

describe("report PDF", () => {
  it("includes every required report structure section", () => {
    expect(reportPdfStructure(data).map((section) => section.id)).toEqual(REPORT_PDF_SECTION_IDS);
    expect(reportPdfStructure(data).find((section) => section.id === "inventory_risks")?.itemCount).toBe(1);
  });

  it("renders a non-empty PDF buffer without persistence", async () => {
    const buffer = await new ReportPdfRenderer().render(data);
    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(buffer.byteLength).toBeGreaterThan(4_000);
  });
});
