import { adminReportSchema, reportSnapshotSchema, type AdminPermission, type AdminRole, type AdminSessionView } from "@jewellery/contracts";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { createApp } from "../app.js";
import type { ApiEnvironment } from "../config/env.js";
import { createLogger } from "../lib/logger.js";
import type { AdminAuthenticatedPrincipal, AdminAuthServicePort } from "../services/admin-auth-service.js";
import type { AdminReportServicePort } from "../services/admin-report-service.js";
import type { ReportDeliveryServicePort } from "../services/report-delivery-service.js";

const environment: ApiEnvironment = { corsAllowedOrigins: ["https://admin.example.test"], demoMode: false, paymentMode: "demo", logLevel: "silent", mongodbUri: "mongodb://127.0.0.1:27017/report-route-test", nodeEnvironment: "test", orderAccessTokenSecret: "test-order-access-secret-with-at-least-32-characters", port: 4000, rateLimitMax: 1_000, rateLimitWindowMs: 60_000, storefrontUrl: "https://store.example.test", trustProxyHops: 0 };
const sessionView: AdminSessionView = { brand: { id: "507f1f77bcf86cd799439011", name: "Fixture Jewellery" }, expiresAt: "2026-08-12T00:00:00.000Z", permissions: ["reports.view", "reports.generate"], user: { email: "owner@example.test", id: "507f1f77bcf86cd799439013", name: "Owner", role: "owner" } };

function auth(role: AdminRole, permissions: readonly AdminPermission[], auditForbidden = vi.fn()): AdminAuthServicePort {
  const principal: AdminAuthenticatedPrincipal = { brandId: sessionView.brand.id, brandName: sessionView.brand.name, expiresAt: new Date(sessionView.expiresAt), permissions, sessionId: "507f1f77bcf86cd799439012", user: { ...sessionView.user, role } };
  return { authenticate: async () => principal, auditForbidden, login: async () => ({ opaqueToken: "a".repeat(43), session: { ...sessionView, permissions: [...permissions], user: principal.user } }), logout: async () => undefined, revokeOtherSessions: async () => 0, rotate: async () => ({ opaqueToken: "b".repeat(43), session: sessionView }), toSessionView: () => sessionView };
}

const snapshot = reportSnapshotSchema.parse({ comparisons: [], executiveSummary: "Two paid orders were captured.", funnel: [], insights: [], inventoryRisks: [], kpis: [], previousPeriod: { from: "2026-07-27", to: "2026-08-02" }, products: [], sources: [], timezone: "Asia/Kolkata" });
const report = adminReportSchema.parse({ createdAt: "2026-08-11T00:00:00.000Z", errorMessage: null, generatedAt: "2026-08-11T00:00:00.000Z", id: "507f1f77bcf86cd799439099", period: { from: "2026-08-03", to: "2026-08-09" }, snapshot, status: "ready", type: "weekly", updatedAt: "2026-08-11T00:00:00.000Z", version: 1 });
function service(): AdminReportServicePort {
  const listItem = { createdAt: report.createdAt, errorMessage: report.errorMessage, executiveSummary: snapshot.executiveSummary, generatedAt: report.generatedAt, id: report.id, period: report.period, status: report.status, timezone: snapshot.timezone, type: report.type, updatedAt: report.updatedAt, version: report.version };
  return { generate: vi.fn().mockResolvedValue(report), get: vi.fn().mockResolvedValue(report), list: vi.fn().mockResolvedValue({ items: [listItem], page: 1, pageSize: 20, totalItems: 1, totalPages: 1 }), regenerate: vi.fn().mockResolvedValue({ ...report, version: 2 }) };
}

function deliveryService(): ReportDeliveryServicePort {
  return {
    deliver: vi.fn().mockResolvedValue({ failedCount: 0, items: [{ attemptedAt: "2026-08-11T00:00:00.000Z", attemptNumber: 1, errorCode: null, id: "507f1f77bcf86cd799439077", kind: "initial", provider: "test", providerMessageId: "provider-1", recipientHash: "abcdef123456", sentAt: "2026-08-11T00:00:00.000Z", status: "sent" }], sentCount: 1, skippedCount: 0 }),
    download: vi.fn().mockResolvedValue({ content: Buffer.from("%PDF-1.7 fixture"), filename: "fixture-weekly-report.pdf" }),
    list: vi.fn().mockResolvedValue({ items: [] }),
  };
}

describe("admin report routes", () => {
  it("allows owners to generate and regenerate validated report periods", async () => {
    const reports = service();
    const app = createApp(environment, { adminAuthService: auth("owner", ["reports.view", "reports.generate"]), adminReportService: reports, databaseReadinessProbe: () => true, logger: createLogger(environment) });
    const generated = await request(app).post("/api/v1/admin/reports/generate").send({ anchorDate: "2026-08-05", type: "weekly" }).expect(200);
    expect(generated.headers["cache-control"]).toBe("no-store");
    expect(generated.body.data).toMatchObject({ status: "ready", version: 1 });
    await request(app).post(`/api/v1/admin/reports/${report.id}/regenerate`).send({}).expect(200);
    expect(reports.regenerate).toHaveBeenCalledWith(expect.anything(), report.id);
    await request(app).post("/api/v1/admin/reports/generate").send({ anchorDate: "not-a-date", type: "weekly" }).expect(400);
  });

  it("allows report viewers to list and open snapshots but forbids manual generation", async () => {
    const reports = service();
    const auditForbidden = vi.fn();
    const app = createApp(environment, { adminAuthService: auth("manager", ["reports.view"], auditForbidden), adminReportService: reports, databaseReadinessProbe: () => true, logger: createLogger(environment) });
    await request(app).get("/api/v1/admin/reports?page=1&pageSize=20&type=weekly").expect(200);
    await request(app).get(`/api/v1/admin/reports/${report.id}`).expect(200);
    await request(app).post("/api/v1/admin/reports/generate").send({ anchorDate: "2026-08-05", type: "weekly" }).expect(403);
    expect(reports.generate).not.toHaveBeenCalled();
    expect(auditForbidden).toHaveBeenCalledWith(expect.anything(), "reports.generate", expect.anything());
  });

  it("forbids roles without report access", async () => {
    const reports = service();
    const app = createApp(environment, { adminAuthService: auth("fulfilment", []), adminReportService: reports, databaseReadinessProbe: () => true, logger: createLogger(environment) });
    await request(app).get("/api/v1/admin/reports?page=1&pageSize=20").expect(403);
    expect(reports.list).not.toHaveBeenCalled();
  });

  it("streams secure PDFs and validates owner-only delivery requests", async () => {
    const delivery = deliveryService();
    const ownerApp = createApp(environment, { adminAuthService: auth("owner", ["reports.view", "reports.generate"]), adminReportService: service(), databaseReadinessProbe: () => true, logger: createLogger(environment), reportDeliveryService: delivery });
    const downloaded = await request(ownerApp).get(`/api/v1/admin/reports/${report.id}/download`).expect(200);
    expect(downloaded.headers["content-type"]).toContain("application/pdf");
    expect(downloaded.headers["content-disposition"]).toBe('attachment; filename="fixture-weekly-report.pdf"');
    await request(ownerApp).post(`/api/v1/admin/reports/${report.id}/deliver`).send({ idempotencyKey: "weekly-2026-08-09" }).expect(200);
    expect(delivery.deliver).toHaveBeenCalledWith(expect.anything(), report.id, { idempotencyKey: "weekly-2026-08-09" }, "initial");
    await request(ownerApp).post(`/api/v1/admin/reports/${report.id}/resend`).send({ idempotencyKey: "bad key with spaces" }).expect(400);

    const viewerDelivery = deliveryService();
    const viewerApp = createApp(environment, { adminAuthService: auth("manager", ["reports.view"]), adminReportService: service(), databaseReadinessProbe: () => true, logger: createLogger(environment), reportDeliveryService: viewerDelivery });
    await request(viewerApp).get(`/api/v1/admin/reports/${report.id}/download`).expect(200);
    await request(viewerApp).post(`/api/v1/admin/reports/${report.id}/deliver`).send({ idempotencyKey: "viewer-attempt" }).expect(403);
    expect(viewerDelivery.deliver).not.toHaveBeenCalled();
  });
});
