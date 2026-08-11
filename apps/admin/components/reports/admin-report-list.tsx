"use client";

import { REPORT_TYPES, reportGenerationStatusSchema, type AdminAutomationStatus, type AdminReport, type AdminReportGenerateBody, type AdminReportList, type AdminReportListQuery, type ReportType } from "@jewellery/contracts";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { generateAdminReport, getAdminAutomationStatus, listAdminReports } from "../../lib/admin-api-client";
import { useAdminSession } from "../protected-admin-shell";

export type ReportListLoader = (query: AdminReportListQuery) => Promise<AdminReportList>;
export type ReportGenerator = (input: AdminReportGenerateBody) => Promise<AdminReport>;
export type AutomationStatusLoader = () => Promise<AdminAutomationStatus>;
function today(): string { const value = new Date(); return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`; }
function label(value: string): string { return value.replaceAll("_", " "); }

export function AdminReportListPage({ generate = generateAdminReport, load = listAdminReports, loadAutomation = getAdminAutomationStatus }: Readonly<{ generate?: ReportGenerator; load?: ReportListLoader; loadAutomation?: AutomationStatusLoader }>) {
  const session = useAdminSession();
  const canGenerate = session.permissions.includes("reports.generate");
  const [query, setQuery] = useState<AdminReportListQuery>({ page: 1, pageSize: 20 });
  const [data, setData] = useState<AdminReportList>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [automation, setAutomation] = useState<AdminAutomationStatus>();
  const [automationError, setAutomationError] = useState<string>();

  useEffect(() => { let active = true; load(query).then((value) => { if (active) { setData(value); setError(undefined); } }).catch((caught: unknown) => { if (active) setError(caught instanceof Error ? caught.message : "Reports could not be loaded."); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [load, query, refresh]);
  useEffect(() => { let active = true; loadAutomation().then((value) => { if (active) { setAutomation(value); setAutomationError(undefined); } }).catch((caught: unknown) => { if (active) setAutomationError(caught instanceof Error ? caught.message : "Automation status could not be loaded."); }); return () => { active = false; }; }, [loadAutomation]);

  async function createReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const values = new FormData(event.currentTarget);
    const input: AdminReportGenerateBody = { anchorDate: String(values.get("anchorDate") ?? ""), type: String(values.get("type") ?? "daily") as ReportType };
    setWorking(true); setError(undefined); setNotice(undefined);
    try { const report = await generate(input); setNotice(report.status === "ready" ? `${label(report.type)} report is ready at version ${report.version}.` : `${label(report.type)} report status: ${report.status}.`); setLoading(true); setRefresh((value) => value + 1); }
    catch (caught: unknown) { setError(caught instanceof Error ? caught.message : "Report generation failed."); }
    finally { setWorking(false); }
  }

  if (!session.permissions.includes("reports.view")) return <main className="catalogue-page"><section className="catalogue-error"><h1>Reports are restricted</h1><p>Your role cannot view business report snapshots.</p></section></main>;
  return <main className="catalogue-page report-list-page">
    <header className="catalogue-title"><div><p className="eyebrow">Stable business records</p><h1>Reports</h1><p>Timezone-aware daily, weekly and monthly snapshots with branded PDF delivery.</p></div></header>
    <section aria-label="Report automation status" className="report-generation-form"><div><p className="eyebrow">Scheduled operations</p><h2>Daily automation</h2><p>{automationError ?? (automation === undefined ? "Loading automation status…" : automation.enabled ? `Active at ${automation.schedule} UTC` : "CRON_SECRET is not configured")}</p></div>{automation === undefined ? null : <><div><strong>Timezone</strong><p>{automation.timezone}</p></div><div><strong>Recipients</strong><p>{automation.recipientsConfigured}</p></div><div><strong>Last run</strong><p>{automation.lastRun === null ? "No run recorded" : `${automation.lastRun.runKey} · ${label(automation.lastRun.status)}`}</p></div>{automation.lastRun?.result === null || automation.lastRun === null ? null : <div><strong>Due reports</strong><p>{automation.lastRun.result.reports.length === 0 ? "None" : automation.lastRun.result.reports.map((report) => `${report.type}: ${report.status}`).join(" · ")}</p></div>}</>}</section>
    {canGenerate ? <form className="report-generation-form" onSubmit={(event) => void createReport(event)}><div><p className="eyebrow">Owner control</p><h2>Generate a report</h2></div><label>Report type<select defaultValue="weekly" name="type">{REPORT_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}</select></label><label>Anchor date<input defaultValue={today()} name="anchorDate" required type="date" /></label><button disabled={working} type="submit">{working ? "Generating…" : "Generate snapshot"}</button></form> : <p className="inventory-permission">You have read-only report access. Only the Owner can generate or regenerate snapshots.</p>}
    <form className="catalogue-filters report-filters" onSubmit={(event) => { event.preventDefault(); const values = new FormData(event.currentTarget); const type = String(values.get("type") ?? ""); const status = String(values.get("status") ?? ""); setLoading(true); setQuery({ page: 1, pageSize: 20, ...(type === "" ? {} : { type: type as ReportType }), ...(status === "" ? {} : { status: reportGenerationStatusSchema.parse(status) }) }); }}><label>Type<select name="type"><option value="">All types</option>{REPORT_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}</select></label><label>Status<select name="status"><option value="">All statuses</option>{reportGenerationStatusSchema.options.map((status) => <option key={status} value={status}>{status}</option>)}</select></label><button type="submit">Apply</button></form>
    {notice === undefined ? null : <p className="shell-notice" aria-live="polite">{notice}</p>}
    {error !== undefined ? <section className="catalogue-error" role="alert"><h2>Reports are unavailable</h2><p>{error}</p><button onClick={() => { setError(undefined); setLoading(true); setRefresh((value) => value + 1); }} type="button">Try again</button></section> : null}
    {loading && data === undefined ? <div aria-busy="true" className="catalogue-loading">Loading reports…</div> : data !== undefined && data.items.length === 0 && !loading ? <section className="catalogue-empty"><h2>No report snapshots</h2><p>Generate a report or adjust the filters.</p></section> : null}
    {data === undefined || data.items.length === 0 ? null : <><div className="catalogue-table-wrap"><table><thead><tr><th>Period</th><th>Type</th><th>Status</th><th>Version</th><th>Timezone</th><th>Summary</th><th /></tr></thead><tbody>{data.items.map((report) => <tr key={report.id}><td><strong>{report.period.from}</strong><small>to {report.period.to}</small></td><td>{report.type}</td><td><span className={`status-pill status-${report.status}`}>{report.status}</span></td><td>v{report.version}</td><td>{report.timezone ?? "Pending"}</td><td className="report-summary-cell">{report.executiveSummary ?? report.errorMessage ?? "Generation in progress."}</td><td><Link href={`/reports/${report.id}`}>Open</Link></td></tr>)}</tbody></table></div><nav aria-label="Report pagination" className="catalogue-pagination"><button disabled={data.page <= 1} onClick={() => { setLoading(true); setQuery((value) => ({ ...value, page: value.page - 1 })); }} type="button">Previous</button><span>Page {data.page} of {Math.max(1, data.totalPages)}</span><button disabled={data.page >= data.totalPages} onClick={() => { setLoading(true); setQuery((value) => ({ ...value, page: value.page + 1 })); }} type="button">Next</button></nav></>}
  </main>;
}
