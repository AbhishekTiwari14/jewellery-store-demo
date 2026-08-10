"use client";

import { formatInr, type AdminAnalyticsBackfillResult, type AdminAnalyticsDashboard, type AdminAnalyticsQuery } from "@jewellery/contracts";
import { useEffect, useMemo, useState, type FormEvent } from "react";

import { backfillAdminAnalytics, getAdminAnalytics } from "../../lib/admin-api-client";
import { useAdminSession } from "../protected-admin-shell";

export type AnalyticsLoader = (query: AdminAnalyticsQuery) => Promise<AdminAnalyticsDashboard>;
export type AnalyticsBackfiller = (query: AdminAnalyticsQuery) => Promise<AdminAnalyticsBackfillResult>;

function day(offset: number): string {
  const value = new Date();
  value.setDate(value.getDate() + offset);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function metricValue(value: number, unit: "count" | "currency_paise" | "percent"): string {
  if (unit === "currency_paise") return new Intl.NumberFormat("en-IN", { currency: "INR", style: "currency" }).format(value / 100);
  if (unit === "percent") return `${value.toFixed(2)}%`;
  return new Intl.NumberFormat("en-IN").format(value);
}

function Comparison({ change }: Readonly<{ change: number | null }>) {
  if (change === null) return <span className="metric-comparison is-new">New vs previous period</span>;
  const prefix = change > 0 ? "+" : "";
  return <span className={`metric-comparison${change < 0 ? " is-down" : ""}`}>{prefix}{change.toFixed(2)}% vs previous period</span>;
}

function BreakdownTable({ rows, title }: Readonly<{ rows: AdminAnalyticsDashboard["breakdowns"]["products"]; title: string }>) {
  return (
    <section className="analytics-table-panel">
      <h2>{title}</h2>
      {rows.length === 0 ? <p className="analytics-empty-inline">No attributed data in this period.</p> : (
        <div className="table-scroll"><table><thead><tr><th>Name</th><th>Sessions</th><th>Views</th><th>Cart</th><th>Checkout</th><th>Orders</th><th>Revenue</th></tr></thead><tbody>
          {rows.map((row) => <tr key={row.key}><td><strong>{row.label}</strong></td><td>{row.sessions}</td><td>{row.views}</td><td>{row.cartAdds}</td><td>{row.checkouts}</td><td>{row.orders}</td><td>{formatInr(row.revenuePaise)}</td></tr>)}
        </tbody></table></div>
      )}
    </section>
  );
}

export function AdminAnalyticsDashboardPage({
  backfill = backfillAdminAnalytics,
  load = getAdminAnalytics,
}: Readonly<{ backfill?: AnalyticsBackfiller; load?: AnalyticsLoader }>) {
  const session = useAdminSession();
  const initial = useMemo<AdminAnalyticsQuery>(() => ({ from: day(-29), to: day(0) }), []);
  const [draft, setDraft] = useState(initial);
  const [query, setQuery] = useState(initial);
  const [dashboard, setDashboard] = useState<AdminAnalyticsDashboard>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    load(query).then((value) => {
      if (active) setDashboard(value);
    }).catch((caught: unknown) => {
      if (active) setError(caught instanceof Error ? caught.message : "Analytics could not be loaded.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [load, query, refresh]);

  function applyRange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(undefined);
    setError(undefined);
    setLoading(true);
    setQuery(draft);
    if (draft.from === query.from && draft.to === query.to) setRefresh((value) => value + 1);
  }

  async function rebuild() {
    setLoading(true);
    setError(undefined);
    setNotice(undefined);
    try {
      const result = await backfill(query);
      setNotice(`${result.daysProcessed} day${result.daysProcessed === 1 ? "" : "s"} rebuilt idempotently.`);
      setRefresh((value) => value + 1);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "Analytics backfill failed.");
      setLoading(false);
    }
  }

  if (!session.permissions.includes("analytics.view")) {
    return <main className="dashboard dashboard-error"><p className="eyebrow">Restricted</p><h1>Analytics permission is required.</h1><p>Your role cannot view customer analytics.</p></main>;
  }

  return (
    <main className="dashboard analytics-dashboard">
      <header className="dashboard-title"><div><p className="eyebrow">First-party intelligence</p><h1>Analytics</h1><p>Consented journeys and server-authoritative commerce outcomes.</p></div>{dashboard === undefined ? null : <p className="data-freshness">Timezone: {dashboard.timezone}<br />Updated {new Date(dashboard.generatedAt).toLocaleString()}</p>}</header>

      <form className="analytics-filters" onSubmit={applyRange}>
        <label>From<input max={draft.to} onChange={(event) => setDraft((value) => ({ ...value, from: event.target.value }))} required type="date" value={draft.from} /></label>
        <label>To<input min={draft.from} onChange={(event) => setDraft((value) => ({ ...value, to: event.target.value }))} required type="date" value={draft.to} /></label>
        <button disabled={loading} type="submit">Apply dates</button>
        {session.permissions.includes("analytics.backfill") ? <button className="secondary-button" disabled={loading} onClick={() => void rebuild()} type="button">Rebuild range</button> : null}
      </form>
      {notice === undefined ? null : <p aria-live="polite" className="shell-notice">{notice}</p>}
      {error === undefined ? null : <div className="analytics-error" role="alert"><strong>Analytics is unavailable.</strong><span>{error}</span><button onClick={() => { setError(undefined); setLoading(true); setRefresh((value) => value + 1); }} type="button">Try again</button></div>}
      {loading && dashboard === undefined ? <section aria-busy="true" aria-label="Loading analytics" className="overview-cards">{[0, 1, 2, 3].map((key) => <div className="skeleton skeleton-card" key={key} />)}</section> : null}
      {dashboard === undefined ? null : (
        <>
          <section aria-label="Analytics metrics" className="analytics-metric-grid">
            {dashboard.metrics.map((metric) => <article key={metric.key}><div><span>{metric.label}</span><button aria-label={`${metric.label} definition: ${metric.definition}`} className="definition-tooltip" title={metric.definition} type="button">?</button></div><strong>{metricValue(metric.value, metric.unit)}</strong><Comparison change={metric.changePercent} /></article>)}
          </section>
          {!dashboard.hasData ? <section className="analytics-empty"><h2>No analytics for this period</h2><p>Consented storefront sessions and paid orders will appear after daily rollups run.</p></section> : null}
          <section className="analytics-trend"><div className="panel-heading"><div><p className="eyebrow">Daily trend</p><h2>Sessions and revenue</h2></div><span>Compared with {dashboard.previousRange.from} to {dashboard.previousRange.to}</span></div>
            <div className="table-scroll"><table><thead><tr><th>Day</th><th>Sessions</th><th>Views</th><th>Cart</th><th>Checkout</th><th>Orders</th><th>Revenue</th></tr></thead><tbody>{dashboard.daily.map((point) => <tr key={point.day}><td>{point.day}</td><td>{point.sessions}</td><td>{point.views}</td><td>{point.cartAdds}</td><td>{point.checkouts}</td><td>{point.orders}</td><td>{formatInr(point.revenuePaise)}</td></tr>)}</tbody></table></div>
          </section>
          <section className="analytics-funnel"><div className="panel-heading"><div><p className="eyebrow">Journey</p><h2>Commerce funnel</h2></div></div><ol>{dashboard.funnel.map((step) => <li key={step.key}><div><span>{step.label}<button aria-label={`${step.label} definition: ${step.definition}`} className="definition-tooltip" title={step.definition} type="button">?</button></span><strong>{step.count}</strong></div><div aria-label={`${step.ratePercent}% of sessions`} className="funnel-bar"><span style={{ width: `${Math.min(step.ratePercent, 100)}%` }} /></div><small>{step.ratePercent.toFixed(2)}% of sessions</small></li>)}</ol></section>
          <div className="analytics-breakdowns"><BreakdownTable rows={dashboard.breakdowns.products} title="Products" /><BreakdownTable rows={dashboard.breakdowns.collections} title="Collections" /><BreakdownTable rows={dashboard.breakdowns.sources} title="Sources" /><BreakdownTable rows={dashboard.breakdowns.devices} title="Devices" /></div>
        </>
      )}
    </main>
  );
}
