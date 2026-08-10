"use client";

import type { AdminReport, ReportDeliveryList, ReportDeliveryResult } from "@jewellery/contracts";
import Link from "next/link";
import { useEffect, useState } from "react";

import { deliverAdminReport, downloadAdminReportPdf, getAdminReport, listAdminReportDeliveries, regenerateAdminReport } from "../../lib/admin-api-client";
import { useAdminSession } from "../protected-admin-shell";

export type ReportDetailLoader = (reportId: string) => Promise<AdminReport>;
export type ReportRegenerator = (reportId: string) => Promise<AdminReport>;
export type ReportDeliveryLoader = (reportId: string) => Promise<ReportDeliveryList>;
export type ReportDeliverer = (reportId: string, idempotencyKey: string, resend: boolean) => Promise<ReportDeliveryResult>;
export type ReportDownloader = (reportId: string) => Promise<Readonly<{ blob: Blob; filename: string }>>;

function money(value: number): string { return new Intl.NumberFormat("en-IN", { currency: "INR", style: "currency" }).format(value / 100); }
function valueLabel(value: number, unit: "count" | "currency_paise" | "percent"): string { if (unit === "currency_paise") return money(value); if (unit === "percent") return `${value.toFixed(2)}%`; return new Intl.NumberFormat("en-IN").format(value); }
function label(value: string): string { return value.replaceAll("_", " "); }

export function AdminReportDetailPage({
  deliver = deliverAdminReport,
  download = downloadAdminReportPdf,
  load = getAdminReport,
  loadDeliveries = listAdminReportDeliveries,
  regenerate = regenerateAdminReport,
  reportId,
}: Readonly<{
  deliver?: ReportDeliverer;
  download?: ReportDownloader;
  load?: ReportDetailLoader;
  loadDeliveries?: ReportDeliveryLoader;
  regenerate?: ReportRegenerator;
  reportId: string;
}>) {
  const session = useAdminSession();
  const canGenerate = session.permissions.includes("reports.generate");
  const [report, setReport] = useState<AdminReport>();
  const [deliveries, setDeliveries] = useState<ReportDeliveryList>({ items: [] });
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [working, setWorking] = useState(false);

  useEffect(() => {
    let active = true;
    load(reportId).then((value) => { if (active) setReport(value); }).catch((caught: unknown) => { if (active) setError(caught instanceof Error ? caught.message : "Report could not be loaded."); });
    return () => { active = false; };
  }, [load, reportId]);
  useEffect(() => {
    let active = true;
    loadDeliveries(reportId).then((value) => { if (active) setDeliveries(value); }).catch((caught: unknown) => { if (active) setError(caught instanceof Error ? caught.message : "Report delivery history could not be loaded."); });
    return () => { active = false; };
  }, [loadDeliveries, reportId]);

  async function rerun() {
    setWorking(true); setError(undefined); setNotice(undefined);
    try { const value = await regenerate(reportId); setReport(value); setDeliveries({ items: [] }); setNotice(`Snapshot regenerated as version ${value.version}.`); }
    catch (caught: unknown) { setError(caught instanceof Error ? caught.message : "Report regeneration failed."); }
    finally { setWorking(false); }
  }

  async function savePdf() {
    setWorking(true); setError(undefined);
    try {
      const file = await download(reportId);
      const url = URL.createObjectURL(file.blob);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = file.filename; anchor.click(); URL.revokeObjectURL(url);
      setNotice("Branded PDF downloaded.");
    } catch (caught: unknown) { setError(caught instanceof Error ? caught.message : "Report download failed."); }
    finally { setWorking(false); }
  }

  async function sendPdf() {
    setWorking(true); setError(undefined); setNotice(undefined);
    const resend = deliveries.items.length > 0;
    try {
      const result = await deliver(reportId, `report-${reportId}-${crypto.randomUUID()}`, resend);
      setDeliveries({ items: [...result.items, ...deliveries.items] });
      setNotice(`${result.sentCount} report email${result.sentCount === 1 ? "" : "s"} sent${result.failedCount > 0 ? `; ${result.failedCount} failed` : ""}.`);
    } catch (caught: unknown) { setError(caught instanceof Error ? caught.message : "Report email delivery failed."); }
    finally { setWorking(false); }
  }

  if (!session.permissions.includes("reports.view")) return <main className="catalogue-page"><section className="catalogue-error"><h1>Report is restricted</h1><p>Your role cannot view report snapshots.</p></section></main>;
  if (report === undefined && error === undefined) return <main aria-busy="true" className="catalogue-page">Loading report snapshot…</main>;
  if (report === undefined) return <main className="catalogue-page"><section className="catalogue-error" role="alert"><h1>Report unavailable</h1><p>{error}</p></section></main>;
  const snapshot = report.snapshot;

  return <main className="catalogue-page report-detail-page">
    <header className="editor-title"><div><p className="eyebrow">{report.type} snapshot · version {report.version}</p><h1>{report.period.from}—{report.period.to}</h1><p>Status: {report.status}{snapshot === null ? "" : ` · ${snapshot.timezone}`}</p></div><div className="editor-actions"><Link href="/reports">Back to reports</Link>{snapshot === null ? null : <button disabled={working} onClick={() => void savePdf()} type="button">Download PDF</button>}{canGenerate && snapshot !== null ? <button disabled={working} onClick={() => void sendPdf()} type="button">{deliveries.items.length > 0 ? "Resend report email" : "Email report"}</button> : null}{canGenerate ? <button disabled={working} onClick={() => void rerun()} type="button">{working ? "Working…" : "Regenerate snapshot"}</button> : null}</div></header>
    {notice === undefined ? null : <p className="shell-notice" aria-live="polite">{notice}</p>}{error === undefined ? null : <p className="catalogue-form-error" role="alert">{error}</p>}
    {snapshot === null ? <section className="catalogue-empty"><h2>{report.status === "failed" ? "Generation failed" : "Snapshot is not ready"}</h2><p>{report.errorMessage ?? "Generation is in progress. Refresh shortly."}</p></section> : <>
      <section className="report-executive-summary"><p className="eyebrow">Executive summary</p><h2>{snapshot.executiveSummary}</h2><p>Compared with {snapshot.previousPeriod.from}—{snapshot.previousPeriod.to}. PDF output is rendered from this immutable snapshot.</p></section>
      <section aria-label="Report KPIs" className="analytics-metric-grid">{snapshot.kpis.map((kpi) => { const comparison = snapshot.comparisons.find((item) => item.key === kpi.key); return <article key={kpi.key}><div><span>{kpi.label}</span><span className="definition-tooltip" title={kpi.definition}>?</span></div><strong>{valueLabel(kpi.value, kpi.unit)}</strong><span className={`metric-comparison${(comparison?.changePercent ?? 0) < 0 ? " is-down" : ""}`}>{comparison?.changePercent === null || comparison === undefined ? "New vs previous period" : `${comparison.changePercent > 0 ? "+" : ""}${comparison.changePercent.toFixed(2)}% vs ${valueLabel(comparison.previousValue, comparison.unit)}`}</span></article>; })}</section>
      <section className="analytics-funnel"><h2>Funnel snapshot</h2><ol>{snapshot.funnel.map((step) => <li key={step.key}><div><span>{step.label}</span><strong>{step.count}</strong></div><div className="funnel-bar"><span style={{ width: `${Math.min(100, step.ratePercent)}%` }} /></div><small>{step.ratePercent.toFixed(2)}% of sessions · {step.definition}</small></li>)}</ol></section>
      <div className="analytics-breakdowns">{[["Products", snapshot.products], ["Sources", snapshot.sources]].map(([tableTitle, rows]) => <section className="analytics-table-panel" key={String(tableTitle)}><h2>{String(tableTitle)}</h2>{Array.isArray(rows) && rows.length > 0 ? <div className="table-scroll"><table><thead><tr><th>Name</th><th>Views</th><th>Cart</th><th>Checkout</th><th>Orders</th><th>Revenue</th></tr></thead><tbody>{rows.map((row) => <tr key={row.key}><td>{row.label}</td><td>{row.views}</td><td>{row.cartAdds}</td><td>{row.checkouts}</td><td>{row.orders}</td><td>{money(row.revenuePaise)}</td></tr>)}</tbody></table></div> : <p className="analytics-empty-inline">No attributed data.</p>}</section>)}</div>
      <section className="analytics-table-panel"><h2>Inventory risks at generation</h2>{snapshot.inventoryRisks.length === 0 ? <p className="analytics-empty-inline">No low-stock or out-of-stock risks were captured.</p> : <div className="table-scroll"><table><thead><tr><th>SKU</th><th>Item</th><th>Available</th><th>Threshold</th><th>Risk</th></tr></thead><tbody>{snapshot.inventoryRisks.map((risk) => <tr key={risk.id}><td>{risk.sku}</td><td>{risk.label}</td><td>{risk.available}</td><td>{risk.lowStockThreshold}</td><td><span className={`status-pill status-${risk.risk}`}>{label(risk.risk)}</span></td></tr>)}</tbody></table></div>}</section>
      <section className="report-insight-snapshot"><h2>Insight snapshot</h2>{snapshot.insights.length === 0 ? <p className="analytics-empty-inline">No deterministic insight rules fired for this period.</p> : snapshot.insights.map((insight) => <article key={insight.id}><div><span>{label(insight.ruleId)}</span><strong>{insight.priority} priority · {insight.confidence.level} confidence</strong></div><h3>{insight.title}</h3><p>{insight.observation}</p><ul>{insight.suggestedExperiments.map((experiment) => <li key={experiment}>{experiment}</li>)}</ul></article>)}</section>
      <section className="analytics-table-panel"><h2>Email delivery history</h2>{deliveries.items.length === 0 ? <p className="analytics-empty-inline">This snapshot has not been emailed.</p> : <div className="table-scroll"><table><thead><tr><th>Attempt</th><th>Recipient</th><th>Kind</th><th>Status</th><th>Provider</th><th>Provider ID</th></tr></thead><tbody>{deliveries.items.map((attempt) => <tr key={attempt.id}><td>{attempt.attemptNumber}</td><td>{attempt.recipientHash}</td><td>{attempt.kind}</td><td><span className={`status-pill status-${attempt.status}`}>{attempt.status}</span></td><td>{attempt.provider}</td><td>{attempt.providerMessageId ?? attempt.errorCode ?? "Pending"}</td></tr>)}</tbody></table></div>}</section>
    </>}
  </main>;
}
