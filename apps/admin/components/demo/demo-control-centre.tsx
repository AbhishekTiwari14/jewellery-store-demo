"use client";

import { DEMO_RESET_CONFIRMATION, DEMO_SCENARIOS, type DemoControlStatus, type DemoResetResult, type DemoScenario, type DemoSimulationBody, type DemoSimulationResult } from "@jewellery/contracts";
import { useEffect, useState, type FormEvent } from "react";

import { getDemoControlStatus, resetDemoSimulation, runDemoSimulation } from "../../lib/admin-api-client";
import { useAdminSession } from "../protected-admin-shell";

const scenarioCopy: Readonly<Record<DemoScenario, Readonly<{ description: string; label: string }>>> = {
  checkout_problem: { description: "Strong intent with elevated payment failures and checkout loss.", label: "Checkout Problem" },
  growth_opportunity: { description: "More discovery traffic with room to improve conversion.", label: "Growth Opportunity" },
  healthy_store: { description: "Balanced traffic, cart activity and successful purchases.", label: "Healthy Store" },
  inventory_risk: { description: "Paid demand plus ledger-backed low and out-of-stock signals.", label: "Inventory Risk" },
};

function localDate(offsetDays = 0): string { const value = new Date(); value.setDate(value.getDate() + offsetDays); return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`; }
function readable(value: string): string { return value.replaceAll("_", " "); }

export type DemoStatusLoader = () => Promise<DemoControlStatus>;
export type DemoRunner = (input: DemoSimulationBody) => Promise<DemoSimulationResult>;
export type DemoResetter = (input: { confirmation: typeof DEMO_RESET_CONFIRMATION }) => Promise<DemoResetResult>;

export function DemoControlCentre({ load = getDemoControlStatus, reset = resetDemoSimulation, run = runDemoSimulation }: Readonly<{ load?: DemoStatusLoader; reset?: DemoResetter; run?: DemoRunner }>) {
  const session = useAdminSession();
  const [status, setStatus] = useState<DemoControlStatus>();
  const [scenario, setScenario] = useState<DemoScenario>("healthy_store");
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [working, setWorking] = useState(false);
  const [confirmation, setConfirmation] = useState("");

  useEffect(() => { let active = true; load().then((value) => { if (active) setStatus(value); }).catch((caught: unknown) => { if (active) setError(caught instanceof Error ? caught.message : "Demo controls could not be loaded."); }); return () => { active = false; }; }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const values = new FormData(event.currentTarget);
    setWorking(true); setError(undefined); setNotice(undefined);
    try {
      const result = await run({ from: String(values.get("from") ?? ""), scenario, seed: String(values.get("seed") ?? ""), to: String(values.get("to") ?? "") });
      setStatus({ demoMode: true, latestRun: result });
      setNotice(`${scenarioCopy[result.scenario].label} created ${result.counts.visitors} visitors and ${result.counts.purchases} purchase outcomes from source records.`);
    } catch (caught: unknown) { setError(caught instanceof Error ? caught.message : "The simulation failed."); }
    finally { setWorking(false); }
  }

  async function resetAll() {
    if (confirmation !== DEMO_RESET_CONFIRMATION) return;
    setWorking(true); setError(undefined); setNotice(undefined);
    try {
      const result = await reset({ confirmation: DEMO_RESET_CONFIRMATION });
      setStatus({ demoMode: true, latestRun: null }); setConfirmation("");
      setNotice(`Reset ${result.runsReset} run${result.runsReset === 1 ? "" : "s"}; normal and seeded records were left untouched.`);
    } catch (caught: unknown) { setError(caught instanceof Error ? caught.message : "Demo data could not be reset."); }
    finally { setWorking(false); }
  }

  if (!session.permissions.includes("demo.manage")) return <main className="catalogue-page"><section className="catalogue-error"><h1>Demo controls are restricted</h1><p>Only the Owner can run or reset deterministic store simulations.</p></section></main>;

  const latestRun = status?.latestRun;
  const latestHeading = status === undefined ? "Loading…" : status.latestRun === null ? "No simulated data" : scenarioCopy[status.latestRun.scenario].label;

  return <main className="catalogue-page demo-control-page">
    <header className="catalogue-title"><div><p className="eyebrow">Private · Owner only</p><h1>Demo Control Centre</h1><p>Create reproducible store activity from real domain records. Dashboard metrics are always rebuilt from their sources.</p></div><span className="status-pill status-paid">DEMO_MODE</span></header>
    {error === undefined ? null : <p className="catalogue-form-error" role="alert">{error}</p>}
    {notice === undefined ? null : <p className="shell-notice" aria-live="polite">{notice}</p>}
    <form className="demo-simulator" onSubmit={(event) => void submit(event)}>
      <section className="demo-scenarios" aria-label="One-click scenarios">{DEMO_SCENARIOS.map((value) => <button aria-pressed={scenario === value} key={value} onClick={() => setScenario(value)} type="button"><strong>{scenarioCopy[value].label}</strong><span>{scenarioCopy[value].description}</span></button>)}</section>
      <section className="demo-parameters"><div><p className="eyebrow">Deterministic inputs</p><h2>{scenarioCopy[scenario].label}</h2></div><label>From<input defaultValue={localDate(-13)} name="from" required type="date" /></label><label>To<input defaultValue={localDate()} name="to" required type="date" /></label><label>Random seed<input defaultValue="lunar-demo-2026" maxLength={80} minLength={1} name="seed" required /></label><button className="primary-action" disabled={working} type="submit">{working ? "Rebuilding store…" : "Run scenario"}</button></section>
    </form>
    <section className="demo-result data-panel"><div className="panel-heading"><div><p className="eyebrow">Latest active run</p><h2>{latestHeading}</h2></div>{latestRun == null ? null : <span>{latestRun.from} — {latestRun.to}</span>}</div>
      {latestRun == null ? <div className="empty-state"><p>Run a scenario to create tagged source records.</p></div> : <><div className="demo-counts">{Object.entries(latestRun.counts).map(([key, value]) => <article key={key}><span>{readable(key)}</span><strong>{value}</strong></article>)}<article><span>inventory risks</span><strong>{latestRun.inventoryRiskItems}</strong></article></div><p className="demo-checksum"><strong>Reproducibility checksum</strong><code>{latestRun.semanticChecksum}</code></p></>}
    </section>
    <section className="demo-reset"><div><p className="eyebrow">Selective reset</p><h2>Remove simulator-owned data</h2><p>This reverses simulator inventory adjustments through the immutable ledger, removes only tagged source records, then rebuilds affected analytics, insights and reports.</p></div><label>Type <strong>{DEMO_RESET_CONFIRMATION}</strong><input autoComplete="off" onChange={(event) => setConfirmation(event.target.value)} value={confirmation} /></label><button disabled={working || confirmation !== DEMO_RESET_CONFIRMATION} onClick={() => void resetAll()} type="button">Reset demo data</button></section>
  </main>;
}
