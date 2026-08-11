import {
  ERROR_CODES,
  demoControlStatusSchema,
  demoResetResultSchema,
  demoSimulationResultSchema,
  type DemoControlStatus,
  type DemoResetResult,
  type DemoSimulationBody,
  type DemoSimulationResult,
  type ReportType,
} from "@jewellery/contracts";

import { AppError } from "../errors/app-error.js";
import { buildDemoSimulationPlan } from "../lib/demo-simulation-plan.js";
import { DemoSimulationRepository, type DemoRunRecord, type DemoSimulationRepositoryPort } from "../repositories/demo-simulation-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import { AdminAnalyticsService, type AdminAnalyticsServicePort } from "./admin-analytics-service.js";
import { AdminInsightService, type AdminInsightServicePort } from "./admin-insight-service.js";
import { AdminReportService, type AdminReportServicePort } from "./admin-report-service.js";
import { InventoryService, type InventoryServicePort } from "./inventory-service.js";

const reportTypes: readonly ReportType[] = ["daily", "weekly", "monthly"];

export interface DemoSimulationServicePort {
  getStatus(principal: AdminAuthenticatedPrincipal): Promise<DemoControlStatus>;
  reset(principal: AdminAuthenticatedPrincipal): Promise<DemoResetResult>;
  simulate(principal: AdminAuthenticatedPrincipal, input: DemoSimulationBody): Promise<DemoSimulationResult>;
}

function runResult(run: DemoRunRecord): DemoSimulationResult {
  return demoSimulationResultSchema.parse({
    counts: run.counts,
    from: run.from.toISOString().slice(0, 10),
    inventoryRiskItems: run.inventoryAdjustments.length,
    reportIds: run.reportIds.map((id) => id.toString()),
    runId: run._id.toString(),
    scenario: run.scenario,
    seed: run.seed,
    semanticChecksum: run.semanticChecksum,
    to: run.to.toISOString().slice(0, 10),
  });
}

export class DemoSimulationService implements DemoSimulationServicePort {
  private readonly analytics: AdminAnalyticsServicePort;
  private readonly demoMode: boolean;
  private readonly insights: AdminInsightServicePort;
  private readonly inventory: InventoryServicePort;
  private readonly now: () => Date;
  private readonly reports: AdminReportServicePort;
  private readonly repository: DemoSimulationRepositoryPort;

  public constructor(demoMode: boolean, options: Readonly<{ analytics?: AdminAnalyticsServicePort; insights?: AdminInsightServicePort; inventory?: InventoryServicePort; now?: () => Date; reports?: AdminReportServicePort; repository?: DemoSimulationRepositoryPort }> = {}) {
    this.demoMode = demoMode;
    this.analytics = options.analytics ?? new AdminAnalyticsService();
    this.insights = options.insights ?? new AdminInsightService({ analytics: this.analytics });
    this.inventory = options.inventory ?? new InventoryService();
    this.now = options.now ?? (() => new Date());
    this.reports = options.reports ?? new AdminReportService({ analytics: this.analytics, insights: this.insights });
    this.repository = options.repository ?? new DemoSimulationRepository();
  }

  public async getStatus(principal: AdminAuthenticatedPrincipal): Promise<DemoControlStatus> {
    this.requireAccess(principal);
    const latest = await this.repository.findLatestActive(principal.brandId);
    return demoControlStatusSchema.parse({ demoMode: true, latestRun: latest === null ? null : runResult(latest) });
  }

  public async simulate(principal: AdminAuthenticatedPrincipal, input: DemoSimulationBody): Promise<DemoSimulationResult> {
    this.requireAccess(principal);
    const catalogue = await this.repository.listCatalogue(principal.brandId);
    if (catalogue.length === 0) throw new AppError({ code: ERROR_CODES.CONFLICT, message: "Publish at least one active product variant before running a demo simulation.", statusCode: 409 });
    const plan = buildDemoSimulationPlan({ brandId: principal.brandId, catalogue, ...input });
    const existingRuns = await this.repository.findActiveRuns(principal.brandId);
    const existing = existingRuns.find((run) => run.semanticChecksum === plan.checksum);
    if (existing !== undefined) return runResult(existing);
    const created = await this.repository.createRun({ actorAdminUserId: principal.user.id, brandId: principal.brandId, from: input.from, plan, scenario: input.scenario, seed: input.seed, to: input.to });
    const runId = created._id.toString();
    await this.repository.insertPlan(principal.brandId, runId, plan, new Date(this.now().getTime() + 30 * 86_400_000));

    if (input.scenario === "inventory_risk") {
      const candidates = await this.repository.listInventoryRiskCandidates(principal.brandId, 3);
      for (const [index, candidate] of candidates.entries()) {
        const target = index === 0 ? 0 : Math.min(candidate.lowStockThreshold, Math.max(0, candidate.available - 1));
        const delta = target - candidate.available;
        if (delta === 0) continue;
        await this.inventory.manualAdjust({ actorAdminUserId: principal.user.id, brandId: principal.brandId, delta, inventoryItemId: candidate.inventoryItemId, note: `Demo simulator inventory risk (${runId}).`, operationId: `demo-run-${runId}-${candidate.inventoryItemId}` });
        await this.repository.addInventoryAdjustment(runId, candidate.inventoryItemId, delta);
      }
    }

    const reportIds = await this.rebuild(principal, input.from, input.to, []);
    await this.repository.setReportIds(runId, reportIds);
    const completed = await this.repository.findLatestActive(principal.brandId);
    if (completed === null || completed._id.toString() !== runId) throw new Error("Completed demo simulation run could not be loaded.");
    return runResult(completed);
  }

  public async reset(principal: AdminAuthenticatedPrincipal): Promise<DemoResetResult> {
    this.requireAccess(principal);
    const runs = await this.repository.findActiveRuns(principal.brandId);
    if (runs.length === 0) return demoResetResultSchema.parse({ analyticsEventsDeleted: 0, cartsDeleted: 0, customersDeleted: 0, inventoryAdjustmentsReversed: 0, ordersDeleted: 0, runsReset: 0 });
    let inventoryAdjustmentsReversed = 0;
    for (const run of runs) {
      for (const adjustment of run.inventoryAdjustments) {
        const result = await this.inventory.manualAdjust({ actorAdminUserId: principal.user.id, brandId: principal.brandId, delta: -adjustment.delta, inventoryItemId: adjustment.inventoryItemId.toString(), note: `Reset demo simulator inventory risk (${run._id.toString()}).`, operationId: `demo-reset-${run._id.toString()}-${adjustment.inventoryItemId.toString()}` });
        if (result.changed) inventoryAdjustmentsReversed += 1;
      }
    }
    const runIds = runs.map((run) => run._id.toString());
    const deleted = await this.repository.deleteTaggedData(principal.brandId, runIds);
    await this.repository.markReset(principal.brandId, runIds, this.now());
    const from = runs.reduce((earliest, run) => run.from < earliest ? run.from : earliest, runs[0]!.from).toISOString().slice(0, 10);
    const to = runs.reduce((latest, run) => run.to > latest ? run.to : latest, runs[0]!.to).toISOString().slice(0, 10);
    await this.rebuild(principal, from, to, [...new Set(runs.flatMap((run) => run.reportIds.map((id) => id.toString()))) ]);
    return demoResetResultSchema.parse({ ...deleted, inventoryAdjustmentsReversed, runsReset: runs.length });
  }

  private async rebuild(principal: AdminAuthenticatedPrincipal, from: string, to: string, reportIds: readonly string[]): Promise<readonly string[]> {
    await this.analytics.backfill(principal, { from, to });
    await this.insights.generate(principal, { from, to });
    if (reportIds.length > 0) {
      for (const reportId of reportIds) await this.reports.regenerate(principal, reportId);
      return reportIds;
    }
    const generatedIds: string[] = [];
    for (const type of reportTypes) {
      const report = await this.reports.generate(principal, { anchorDate: to, type });
      const rebuilt = await this.reports.regenerate(principal, report.id);
      generatedIds.push(rebuilt.id);
    }
    return generatedIds;
  }

  private requireAccess(principal: AdminAuthenticatedPrincipal): void {
    if (!this.demoMode) throw new AppError({ code: ERROR_CODES.NOT_FOUND, message: "Demo Control Centre is not available.", statusCode: 404 });
    if (principal.user.role !== "owner" || !principal.permissions.includes("demo.manage")) throw new AppError({ code: ERROR_CODES.FORBIDDEN, message: "Only an Owner may use the Demo Control Centre.", statusCode: 403 });
  }
}
