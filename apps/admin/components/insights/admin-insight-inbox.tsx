"use client";

import type { AdminInsight, AdminInsightGenerateBody, AdminInsightGenerateResult, AdminInsightList, AdminInsightListQuery, InsightStatus } from "@jewellery/contracts";
import { useEffect, useMemo, useState, type FormEvent } from "react";

import { generateAdminInsights, listAdminInsights, setAdminInsightStatus } from "../../lib/admin-api-client";
import { useAdminSession } from "../protected-admin-shell";

export type InsightListLoader = (query: AdminInsightListQuery) => Promise<AdminInsightList>;
export type InsightGenerator = (input: AdminInsightGenerateBody) => Promise<AdminInsightGenerateResult>;
export type InsightStateUpdater = (id: string, status: InsightStatus) => Promise<AdminInsight>;

function day(offset: number): string {
  const value = new Date();
  value.setDate(value.getDate() + offset);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function numberLabel(value: AdminInsight["supportingNumbers"][number]): string {
  if (value.unit === "percent") return `${value.value.toFixed(2)}%`;
  if (value.unit === "units") return `${value.value} unit${value.value === 1 ? "" : "s"}`;
  return new Intl.NumberFormat("en-IN").format(value.value);
}

export function AdminInsightInbox({
  generate = generateAdminInsights,
  load = listAdminInsights,
  updateStatus = setAdminInsightStatus,
}: Readonly<{ generate?: InsightGenerator; load?: InsightListLoader; updateStatus?: InsightStateUpdater }>) {
  const session = useAdminSession();
  const initialRange = useMemo(() => ({ from: day(-6), to: day(0) }), []);
  const [range, setRange] = useState(initialRange);
  const [status, setStatus] = useState<AdminInsightListQuery["status"]>("active");
  const [list, setList] = useState<AdminInsightList>();
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    load({ page: 1, pageSize: 20, status }).then((value) => {
      if (active) setList(value);
    }).catch((caught: unknown) => {
      if (active) setError(caught instanceof Error ? caught.message : "Insights could not be loaded.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [load, refresh, status]);

  async function runRules(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWorking(true); setError(undefined); setNotice(undefined);
    try {
      const result = await generate(range);
      setNotice(result.generatedCount === 0 ? "No rules fired for this period." : `${result.generatedCount} explainable insight${result.generatedCount === 1 ? "" : "s"} generated.`);
      setStatus("active"); setLoading(true); setRefresh((value) => value + 1);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "Insight generation failed.");
    } finally { setWorking(false); }
  }

  async function changeState(insight: AdminInsight, next: InsightStatus) {
    setWorking(true); setError(undefined); setNotice(undefined);
    try {
      await updateStatus(insight.id, next);
      setNotice(`Insight marked ${next}.`); setLoading(true); setRefresh((value) => value + 1);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "Insight state could not be changed.");
    } finally { setWorking(false); }
  }

  if (!session.permissions.includes("analytics.view")) {
    return <main className="dashboard dashboard-error"><p className="eyebrow">Restricted</p><h1>Analytics permission is required.</h1><p>Your role cannot view the business insight inbox.</p></main>;
  }

  return (
    <main className="dashboard insight-inbox">
      <header className="dashboard-title"><div><p className="eyebrow">Deterministic decision support</p><h1>Insight inbox</h1><p>Explainable rules over rollups, orders and current inventory. No LLM is used.</p></div></header>
      <form className="analytics-filters" onSubmit={(event) => void runRules(event)}>
        <label>From<input max={range.to} onChange={(event) => setRange((value) => ({ ...value, from: event.target.value }))} required type="date" value={range.from} /></label>
        <label>To<input min={range.from} onChange={(event) => setRange((value) => ({ ...value, to: event.target.value }))} required type="date" value={range.to} /></label>
        <button disabled={working} type="submit">Run insight rules</button>
      </form>
      <nav aria-label="Insight states" className="insight-state-tabs">
        {(["active", "dismissed", "resolved", "all"] as const).map((value) => <button aria-current={status === value ? "page" : undefined} disabled={loading && status === value} key={value} onClick={() => { setError(undefined); setLoading(true); setStatus(value); }} type="button">{value}</button>)}
      </nav>
      {notice === undefined ? null : <p aria-live="polite" className="shell-notice">{notice}</p>}
      {error === undefined ? null : <div className="analytics-error" role="alert"><strong>Insight inbox is unavailable.</strong><span>{error}</span><button onClick={() => { setError(undefined); setLoading(true); setRefresh((value) => value + 1); }} type="button">Try again</button></div>}
      {loading && list === undefined ? <section aria-busy="true" aria-label="Loading insight inbox" className="insight-card-list">{[0, 1, 2].map((key) => <div className="skeleton skeleton-card" key={key} />)}</section> : null}
      {list !== undefined && list.items.length === 0 && !loading ? <section className="analytics-empty"><h2>No {status === "all" ? "" : status} insights</h2><p>Run the rules for a period, or choose another inbox state.</p></section> : null}
      {list === undefined ? null : <section aria-label="Business insights" className="insight-card-list">
        {list.items.map((insight) => <article className={`insight-card priority-${insight.priority}`} key={insight.id}>
          <header><div><span className="insight-rule">{insight.ruleId.replaceAll("_", " ")}</span><h2>{insight.title}</h2><p>{insight.subject.label}</p></div><div className="insight-badges"><span>{insight.priority} priority</span><span title={insight.confidence.basis}>{insight.confidence.level} confidence · {Math.round(insight.confidence.score * 100)}%</span><span>{insight.status}</span></div></header>
          <p className="insight-observation">{insight.observation}</p>
          <dl className="insight-numbers">{insight.supportingNumbers.map((number) => <div key={number.key}><dt>{number.label}</dt><dd>{numberLabel(number)}</dd></div>)}</dl>
          <div className="insight-explanation"><p><strong>Comparison:</strong> {insight.comparisonPeriod.current.from}–{insight.comparisonPeriod.current.to} vs {insight.comparisonPeriod.previous.from}–{insight.comparisonPeriod.previous.to}</p><p><strong>Confidence basis:</strong> {insight.confidence.basis}</p></div>
          <div className="insight-experiments"><h3>Suggested experiments</h3><ul>{insight.suggestedExperiments.map((experiment) => <li key={experiment}>{experiment}</li>)}</ul></div>
          <footer>{insight.status === "active" ? <><button disabled={working} onClick={() => void changeState(insight, "resolved")} type="button">Mark resolved</button><button className="secondary-button" disabled={working} onClick={() => void changeState(insight, "dismissed")} type="button">Dismiss</button></> : <button disabled={working} onClick={() => void changeState(insight, "active")} type="button">Reopen</button>}</footer>
        </article>)}
      </section>}
    </main>
  );
}
