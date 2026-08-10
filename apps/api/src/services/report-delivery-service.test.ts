import { reportSnapshotSchema, type AdminReportListQuery, type ReportSnapshot, type ReportType } from "@jewellery/contracts";
import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import type { AdminReportRecord, AdminReportRepositoryPort } from "../repositories/admin-report-repository.js";
import type { ReportBrandConfig, ReportBrandRepositoryPort } from "../repositories/report-brand-repository.js";
import type { ReportDeliveryRecord, ReportDeliveryRepositoryPort } from "../repositories/report-delivery-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import type { EmailMessage, EmailProvider } from "./email-provider.js";
import { ReportDeliveryService } from "./report-delivery-service.js";

const now = new Date("2026-08-11T12:00:00.000Z");
const reportId = "507f1f77bcf86cd799439099";
const snapshot = reportSnapshotSchema.parse({ comparisons: [], executiveSummary: "Orders and revenue remained considered.", funnel: [], insights: [], inventoryRisks: [], kpis: [], previousPeriod: { from: "2026-07-27", to: "2026-08-02" }, products: [], sources: [], timezone: "Asia/Kolkata" });
const record: AdminReportRecord = { _id: new Types.ObjectId(reportId), createdAt: now, errorMessage: null, generatedAt: now, periodEnd: new Date("2026-08-09T00:00:00.000Z"), periodStart: new Date("2026-08-03T00:00:00.000Z"), snapshot, status: "ready", type: "weekly", updatedAt: now, version: 2 };
const brand: ReportBrandConfig = { contactEmail: "care@example.test", legalName: "Fixture Jewellery Private Limited", name: "Fixture Jewellery", reportRecipients: ["owner@example.test", "finance@example.test"], tagline: "Jewellery, considered.", theme: { accentColour: "#b08d57", backgroundColour: "#f7f2ec", primaryColour: "#2f2421", textColour: "#241d1a" } };
const principal: AdminAuthenticatedPrincipal = { brandId: "507f1f77bcf86cd799439011", brandName: brand.name, expiresAt: new Date("2026-08-12T00:00:00.000Z"), permissions: ["reports.view", "reports.generate"], sessionId: "507f1f77bcf86cd799439012", user: { email: "owner@example.test", id: "507f1f77bcf86cd799439013", name: "Owner", role: "owner" } };

class FakeReportRepository implements AdminReportRepositoryPort {
  public readonly statuses: { deliveredAt: Date | null; status: "pending" | "sent" | "failed" }[] = [];
  public async beginGeneration(_brandId: string, _type: ReportType, _period: Readonly<{ from: string; to: string }>) { return { record, shouldGenerate: false }; }
  public async beginRegeneration(_brandId: string, _reportId: string) { return record; }
  public async complete(_brandId: string, _reportId: string, _version: number, _snapshot: ReportSnapshot, _generatedAt: Date) { return record; }
  public async fail(_brandId: string, _reportId: string, _version: number, _errorMessage: string) { return undefined; }
  public async findById(_brandId: string, requestedId: string) { return requestedId === reportId ? record : null; }
  public async list(_brandId: string, _query: AdminReportListQuery) { return { items: [record], totalItems: 1 }; }
  public async setDeliveryStatus(_brandId: string, _reportId: string, status: "pending" | "sent" | "failed", deliveredAt: Date | null) { this.statuses.push({ deliveredAt, status }); }
}

class FakeDeliveryRepository implements ReportDeliveryRepositoryPort {
  private readonly records = new Map<string, ReportDeliveryRecord>();
  public async claim(input: Parameters<ReportDeliveryRepositoryPort["claim"]>[0]) {
    const key = `${input.idempotencyKey}:${input.recipientHash}`;
    const existing = this.records.get(key); if (existing !== undefined) return { claimed: false, record: existing };
    const created: ReportDeliveryRecord = { _id: new Types.ObjectId(), attemptedAt: input.now, attemptNumber: this.records.size + 1, errorCode: null, kind: input.kind, provider: input.provider, providerMessageId: null, recipientHash: input.recipientHash, sentAt: null, status: "pending" };
    this.records.set(key, created); return { claimed: true, record: created };
  }
  public async list(_brandId: string, _reportId: string) { return [...this.records.values()].reverse(); }
  public async markFailed(_brandId: string, deliveryId: string, errorCode: string) { return this.replace(deliveryId, { errorCode, status: "failed" }); }
  public async markSent(_brandId: string, deliveryId: string, providerMessageId: string, sentAt: Date) { return this.replace(deliveryId, { providerMessageId, sentAt, status: "sent" }); }
  private replace(deliveryId: string, patch: Partial<ReportDeliveryRecord>): ReportDeliveryRecord {
    for (const [key, value] of this.records) if (value._id.toString() === deliveryId) { const changed = { ...value, ...patch }; this.records.set(key, changed); return changed; }
    throw new Error("Delivery record was not found.");
  }
}

class FakeEmailProvider implements EmailProvider {
  public readonly name = "test" as const;
  public readonly messages: EmailMessage[] = [];
  public shouldFail = false;
  public async send(message: EmailMessage) { this.messages.push(message); if (this.shouldFail) throw new Error("Provider unavailable"); return { messageId: `provider-${this.messages.length}` }; }
}

function service(emailProvider = new FakeEmailProvider()) {
  const reports = new FakeReportRepository(); const deliveries = new FakeDeliveryRepository();
  const brands: ReportBrandRepositoryPort = { find: async () => brand };
  const instance = new ReportDeliveryService({ brands, deliveries, emailProvider, now: () => now, pdf: { render: async () => Buffer.from("%PDF-1.7 fixture") }, reports });
  return { deliveries, emailProvider, instance, reports };
}

describe("ReportDeliveryService", () => {
  it("attaches an in-memory PDF, records provider IDs, and skips a repeated idempotency key", async () => {
    const fixture = service();
    const first = await fixture.instance.deliver(principal, reportId, { idempotencyKey: "weekly-2026-08-09" }, "initial");
    const repeated = await fixture.instance.deliver(principal, reportId, { idempotencyKey: "weekly-2026-08-09" }, "initial");
    expect(first).toMatchObject({ failedCount: 0, sentCount: 2, skippedCount: 0 });
    expect(repeated).toMatchObject({ failedCount: 0, sentCount: 2, skippedCount: 2 });
    expect(fixture.emailProvider.messages).toHaveLength(2);
    expect(fixture.emailProvider.messages[0]?.attachments?.[0]).toMatchObject({ contentType: "application/pdf", filename: expect.stringMatching(/\.pdf$/) });
    expect(Buffer.from(fixture.emailProvider.messages[0]?.attachments?.[0]?.contentBase64 ?? "", "base64").toString()).toContain("%PDF-");
    expect(first.items[0]?.providerMessageId).toBe("provider-1");
    expect(fixture.reports.statuses.at(-1)?.status).toBe("sent");
  });

  it("supports resend with a new key and records provider failures without throwing away the attempt", async () => {
    const fixture = service();
    await fixture.instance.deliver(principal, reportId, { idempotencyKey: "initial-key" }, "initial");
    fixture.emailProvider.shouldFail = true;
    const resent = await fixture.instance.deliver(principal, reportId, { idempotencyKey: "resend-key" }, "resend");
    expect(resent).toMatchObject({ failedCount: 2, sentCount: 0, skippedCount: 0 });
    expect(resent.items.every((item) => item.kind === "resend" && item.errorCode === "Error")).toBe(true);
    expect(fixture.reports.statuses.at(-1)?.status).toBe("failed");
    await expect(fixture.instance.list(principal, reportId)).resolves.toMatchObject({ items: expect.arrayContaining([expect.objectContaining({ kind: "resend", status: "failed" })]) });
  });
});
