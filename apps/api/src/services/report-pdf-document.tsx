import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import type { ReportPdfData } from "./report-pdf-structure.js";

function colour(value: string, fallback: string): string {
  return /^#[\da-f]{3}([\da-f]{3})?$/i.test(value) ? value : fallback;
}

function money(value: number): string {
  return new Intl.NumberFormat("en-IN", { currency: "INR", maximumFractionDigits: 0, style: "currency" }).format(value / 100);
}

function metric(value: number, unit: "count" | "currency_paise" | "percent"): string {
  if (unit === "currency_paise") return money(value);
  if (unit === "percent") return `${value.toFixed(2)}%`;
  return new Intl.NumberFormat("en-IN").format(value);
}

function title(value: string): string { return value.replaceAll("_", " "); }

export function ReportPdfDocument({ data }: Readonly<{ data: ReportPdfData }>) {
  const primary = colour(data.brand.theme.primaryColour, "#2f2421");
  const accent = colour(data.brand.theme.accentColour, "#b08d57");
  const paper = colour(data.brand.theme.backgroundColour, "#f7f2ec");
  const ink = colour(data.brand.theme.textColour, "#241d1a");
  const styles = StyleSheet.create({
    page: { backgroundColor: "#ffffff", color: ink, fontFamily: "Helvetica", fontSize: 9, paddingBottom: 46, paddingHorizontal: 38, paddingTop: 36 },
    cover: { backgroundColor: primary, color: paper, justifyContent: "space-between", padding: 54 },
    coverAccent: { backgroundColor: accent, height: 4, marginBottom: 28, width: 76 },
    coverBrand: { fontFamily: "Helvetica-Bold", fontSize: 12, letterSpacing: 2.5, textTransform: "uppercase" },
    coverTitle: { fontFamily: "Times-Bold", fontSize: 42, lineHeight: 1.08, marginBottom: 18, maxWidth: 420 },
    coverMeta: { fontSize: 11, lineHeight: 1.6, opacity: 0.85 },
    eyebrow: { color: accent, fontFamily: "Helvetica-Bold", fontSize: 7, letterSpacing: 1.8, marginBottom: 7, textTransform: "uppercase" },
    heading: { color: primary, fontFamily: "Times-Bold", fontSize: 22, marginBottom: 14 },
    subheading: { color: primary, fontFamily: "Times-Bold", fontSize: 14, marginBottom: 9, marginTop: 19 },
    summary: { backgroundColor: paper, borderLeftColor: accent, borderLeftWidth: 3, fontFamily: "Times-Roman", fontSize: 16, lineHeight: 1.5, marginBottom: 18, padding: 18 },
    kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    kpi: { borderColor: "#dfd7cf", borderRadius: 3, borderWidth: 1, minHeight: 74, padding: 10, width: "31.8%" },
    kpiLabel: { color: "#6b5e56", fontSize: 7, marginBottom: 8, textTransform: "uppercase" },
    kpiValue: { color: primary, fontFamily: "Times-Bold", fontSize: 17, marginBottom: 5 },
    small: { color: "#74675f", fontSize: 7, lineHeight: 1.35 },
    table: { borderColor: "#ded5cc", borderTopWidth: 1, marginBottom: 12 },
    tableRow: { borderBottomColor: "#e8e1da", borderBottomWidth: 1, flexDirection: "row", minHeight: 24, paddingVertical: 6 },
    tableHeader: { backgroundColor: paper, color: primary, fontFamily: "Helvetica-Bold", fontSize: 7, textTransform: "uppercase" },
    wide: { paddingHorizontal: 5, width: "34%" },
    cell: { paddingHorizontal: 5, width: "13.2%" },
    riskCell: { paddingHorizontal: 5, width: "16.5%" },
    riskWide: { paddingHorizontal: 5, width: "34%" },
    funnelRow: { alignItems: "center", borderBottomColor: "#e8e1da", borderBottomWidth: 1, flexDirection: "row", gap: 10, paddingVertical: 8 },
    funnelLabel: { width: "26%" },
    funnelTrack: { backgroundColor: "#eee8e2", height: 7, width: "45%" },
    funnelFill: { backgroundColor: accent, height: 7 },
    funnelMetric: { fontFamily: "Helvetica-Bold", textAlign: "right", width: "24%" },
    insight: { borderColor: "#ded5cc", borderRadius: 3, borderWidth: 1, marginBottom: 9, padding: 12 },
    insightTop: { color: accent, fontFamily: "Helvetica-Bold", fontSize: 7, marginBottom: 6, textTransform: "uppercase" },
    insightTitle: { color: primary, fontFamily: "Times-Bold", fontSize: 12, marginBottom: 5 },
    body: { fontSize: 8.5, lineHeight: 1.45 },
    footer: { bottom: 18, color: "#8a7c73", flexDirection: "row", fontSize: 7, justifyContent: "space-between", left: 38, position: "absolute", right: 38 },
    empty: { color: "#74675f", fontStyle: "italic", marginBottom: 12 },
  });

  const Footer = () => <View fixed style={styles.footer}><Text>{data.brand.legalName} · Confidential business report</Text><Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} /></View>;
  const BreakdownTable = ({ rows, sectionTitle }: Readonly<{ rows: ReportPdfData["snapshot"]["products"]; sectionTitle: string }>) => <>
    <Text style={styles.subheading}>{sectionTitle}</Text>
    {rows.length === 0 ? <Text style={styles.empty}>No attributed data for this period.</Text> : <View style={styles.table}>
      <View fixed style={[styles.tableRow, styles.tableHeader]}><Text style={styles.wide}>Name</Text><Text style={styles.cell}>Views</Text><Text style={styles.cell}>Cart</Text><Text style={styles.cell}>Checkout</Text><Text style={styles.cell}>Orders</Text><Text style={styles.cell}>Revenue</Text></View>
      {rows.slice(0, 12).map((row) => <View key={row.key} wrap={false} style={styles.tableRow}><Text style={styles.wide}>{row.label}</Text><Text style={styles.cell}>{row.views}</Text><Text style={styles.cell}>{row.cartAdds}</Text><Text style={styles.cell}>{row.checkouts}</Text><Text style={styles.cell}>{row.orders}</Text><Text style={styles.cell}>{money(row.revenuePaise)}</Text></View>)}
    </View>}
  </>;

  return <Document author={data.brand.legalName} subject={`${data.type} business report`} title={`${data.brand.name} ${data.type} report`}>
    <Page size="A4" style={[styles.page, styles.cover]}>
      <View><Text style={styles.coverBrand}>{data.brand.name}</Text><Text style={styles.coverMeta}>{data.brand.tagline}</Text></View>
      <View><View style={styles.coverAccent} /><Text style={styles.coverTitle}>{title(data.type)} business report</Text><Text style={styles.coverMeta}>{data.period.from} — {data.period.to}{"\n"}Snapshot version {data.version} · {data.snapshot.timezone}</Text></View>
      <Text style={styles.coverMeta}>Generated {new Date(data.generatedAt).toLocaleString("en-IN", { timeZone: data.snapshot.timezone })}</Text>
    </Page>
    <Page size="A4" style={styles.page}><Footer /><Text style={styles.eyebrow}>At a glance</Text><Text style={styles.heading}>Executive summary</Text><Text style={styles.summary}>{data.snapshot.executiveSummary}</Text><Text style={styles.eyebrow}>Key performance indicators</Text><View style={styles.kpiGrid}>{data.snapshot.kpis.map((kpi) => <View key={kpi.key} style={styles.kpi}><Text style={styles.kpiLabel}>{kpi.label}</Text><Text style={styles.kpiValue}>{metric(kpi.value, kpi.unit)}</Text><Text style={styles.small}>{kpi.definition}</Text></View>)}</View></Page>
    <Page size="A4" style={styles.page}><Footer /><Text style={styles.eyebrow}>Period movement</Text><Text style={styles.heading}>Comparisons & funnel</Text><View style={styles.table}><View fixed style={[styles.tableRow, styles.tableHeader]}><Text style={styles.wide}>Metric</Text><Text style={styles.wide}>Current</Text><Text style={styles.wide}>Previous</Text></View>{data.snapshot.comparisons.map((item) => <View key={item.key} wrap={false} style={styles.tableRow}><Text style={styles.wide}>{item.label}</Text><Text style={styles.wide}>{metric(item.value, item.unit)}</Text><Text style={styles.wide}>{metric(item.previousValue, item.unit)}{item.changePercent === null ? "" : ` (${item.changePercent > 0 ? "+" : ""}${item.changePercent.toFixed(1)}%)`}</Text></View>)}</View><Text style={styles.subheading}>Customer funnel</Text>{data.snapshot.funnel.map((step) => <View key={step.key} wrap={false} style={styles.funnelRow}><Text style={styles.funnelLabel}>{step.label}</Text><View style={styles.funnelTrack}><View style={[styles.funnelFill, { width: `${Math.min(100, step.ratePercent)}%` }]} /></View><Text style={styles.funnelMetric}>{step.count} · {step.ratePercent.toFixed(1)}%</Text></View>)}</Page>
    <Page size="A4" style={styles.page}><Footer /><Text style={styles.eyebrow}>Commercial performance</Text><Text style={styles.heading}>Products & acquisition</Text><BreakdownTable rows={data.snapshot.products} sectionTitle="Product performance" /><BreakdownTable rows={data.snapshot.sources} sectionTitle="Traffic sources" /></Page>
    <Page size="A4" style={styles.page}><Footer /><Text style={styles.eyebrow}>Operational watchlist</Text><Text style={styles.heading}>Inventory risks</Text>{data.snapshot.inventoryRisks.length === 0 ? <Text style={styles.empty}>No low-stock or out-of-stock risks were captured.</Text> : <View style={styles.table}><View fixed style={[styles.tableRow, styles.tableHeader]}><Text style={styles.riskCell}>SKU</Text><Text style={styles.riskWide}>Item</Text><Text style={styles.riskCell}>Available</Text><Text style={styles.riskCell}>Threshold</Text><Text style={styles.riskCell}>Risk</Text></View>{data.snapshot.inventoryRisks.map((risk) => <View key={risk.id} wrap={false} style={styles.tableRow}><Text style={styles.riskCell}>{risk.sku}</Text><Text style={styles.riskWide}>{risk.label}</Text><Text style={styles.riskCell}>{risk.available}</Text><Text style={styles.riskCell}>{risk.lowStockThreshold}</Text><Text style={styles.riskCell}>{title(risk.risk)}</Text></View>)}</View>}<Text style={styles.subheading}>Deterministic insights</Text>{data.snapshot.insights.length === 0 ? <Text style={styles.empty}>No insight rules fired for this period.</Text> : data.snapshot.insights.map((insight) => <View key={insight.id} wrap={false} style={styles.insight}><Text style={styles.insightTop}>{title(insight.ruleId)} · {insight.priority} priority · {insight.confidence.level} confidence</Text><Text style={styles.insightTitle}>{insight.title}</Text><Text style={styles.body}>{insight.observation}</Text>{insight.suggestedExperiments.slice(0, 2).map((experiment) => <Text key={experiment} style={styles.small}>• {experiment}</Text>)}</View>)}</Page>
  </Document>;
}
