import type { ReportSnapshot, ReportType } from "@jewellery/contracts";

import type { ReportBrandConfig } from "../repositories/report-brand-repository.js";

export const REPORT_PDF_SECTION_IDS = [
  "cover",
  "executive_summary",
  "kpis",
  "comparisons",
  "funnel",
  "products",
  "sources",
  "inventory_risks",
  "insights",
  "footer",
] as const;

export type ReportPdfData = Readonly<{
  brand: ReportBrandConfig;
  generatedAt: string;
  period: Readonly<{ from: string; to: string }>;
  snapshot: ReportSnapshot;
  type: ReportType;
  version: number;
}>;

export function reportPdfStructure(data: ReportPdfData): readonly Readonly<{ id: (typeof REPORT_PDF_SECTION_IDS)[number]; itemCount: number }>[] {
  return [
    { id: "cover", itemCount: 1 },
    { id: "executive_summary", itemCount: 1 },
    { id: "kpis", itemCount: data.snapshot.kpis.length },
    { id: "comparisons", itemCount: data.snapshot.comparisons.length },
    { id: "funnel", itemCount: data.snapshot.funnel.length },
    { id: "products", itemCount: data.snapshot.products.length },
    { id: "sources", itemCount: data.snapshot.sources.length },
    { id: "inventory_risks", itemCount: data.snapshot.inventoryRisks.length },
    { id: "insights", itemCount: data.snapshot.insights.length },
    { id: "footer", itemCount: 1 },
  ];
}
