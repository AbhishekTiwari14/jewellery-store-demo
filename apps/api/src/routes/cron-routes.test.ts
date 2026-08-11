import type { AdminPermission, AdminRole, AdminSessionView } from "@jewellery/contracts";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { createApp } from "../app.js";
import type { ApiEnvironment } from "../config/env.js";
import { createLogger } from "../lib/logger.js";
import type { AdminAuthenticatedPrincipal, AdminAuthServicePort } from "../services/admin-auth-service.js";
import type { CronServicePort } from "../services/cron-service.js";

const secret = "fixture-cron-secret-at-least-16";
const environment: ApiEnvironment = { corsAllowedOrigins: ["https://admin.example.test"], cronSecret: secret, demoMode: false, paymentMode: "demo", logLevel: "silent", mongodbUri: "mongodb://127.0.0.1:27017/cron-route-test", nodeEnvironment: "test", orderAccessTokenSecret: "test-order-access-secret-with-at-least-32-characters", port: 4000, rateLimitMax: 1_000, rateLimitWindowMs: 60_000, storefrontUrl: "https://store.example.test", trustProxyHops: 0 };
const sessionView: AdminSessionView = { brand: { id: "507f1f77bcf86cd799439011", name: "Fixture Jewellery" }, expiresAt: "2026-08-12T00:00:00.000Z", permissions: ["reports.view"], user: { email: "owner@example.test", id: "507f1f77bcf86cd799439013", name: "Owner", role: "owner" } };

function auth(role: AdminRole, permissions: readonly AdminPermission[]): AdminAuthServicePort {
  const principal: AdminAuthenticatedPrincipal = { brandId: sessionView.brand.id, brandName: sessionView.brand.name, expiresAt: new Date(sessionView.expiresAt), permissions, sessionId: "507f1f77bcf86cd799439012", user: { ...sessionView.user, role } };
  return { authenticate: async () => principal, auditForbidden: vi.fn(), login: async () => ({ opaqueToken: "a".repeat(43), session: { ...sessionView, permissions: [...permissions], user: principal.user } }), logout: async () => undefined, revokeOtherSessions: async () => 0, rotate: async () => ({ opaqueToken: "b".repeat(43), session: sessionView }), toSessionView: () => sessionView };
}

function cron(): CronServicePort {
  return {
    run: vi.fn().mockResolvedValue({ brandResults: [], completedAt: "2026-08-11T12:01:00.000Z", duplicate: false, errors: [], id: "507f1f77bcf86cd799439099", runKey: "2026-08-11", startedAt: "2026-08-11T12:00:00.000Z", status: "completed", summary: { brandsFailed: 0, brandsProcessed: 1, reportEmailsSent: 1, reportsFailed: 0, reportsGenerated: 1, reservationsAlreadyProcessed: 0, reservationsReleased: 2, reservationsScanned: 2, rollupsGenerated: 1 } }),
    status: vi.fn().mockResolvedValue({ enabled: true, lastRun: { completedAt: "2026-08-11T12:01:00.000Z", errors: [], result: { brandId: sessionView.brand.id, localDate: "2026-08-11", reports: [{ reportId: "507f1f77bcf86cd799439099", status: "sent", type: "daily" }], rollupDay: "2026-08-10", rollupGenerated: true, status: "completed", timezone: "Asia/Kolkata" }, runKey: "2026-08-11", startedAt: "2026-08-11T12:00:00.000Z", status: "completed" }, recipientsConfigured: 1, schedule: "0 12 * * *", timezone: "Asia/Kolkata" }),
  };
}

describe("cron routes", () => {
  it("requires the exact CRON_SECRET bearer token", async () => {
    const service = cron(); const app = createApp(environment, { adminAuthService: auth("owner", ["reports.view"]), cronService: service, databaseReadinessProbe: () => true, logger: createLogger(environment) });
    await request(app).get("/api/v1/cron/daily").expect(401);
    await request(app).get("/api/v1/cron/daily").set("Authorization", "Bearer wrong-secret-value").expect(401);
    const response = await request(app).get("/api/v1/cron/daily").set("Authorization", `Bearer ${secret}`).expect(200);
    expect(response.body.data).toMatchObject({ duplicate: false, status: "completed" }); expect(service.run).toHaveBeenCalledOnce();
  });

  it("exposes brand-scoped automation status only to report viewers", async () => {
    const service = cron(); const viewerApp = createApp(environment, { adminAuthService: auth("manager", ["reports.view"]), cronService: service, databaseReadinessProbe: () => true, logger: createLogger(environment) });
    const response = await request(viewerApp).get("/api/v1/admin/automation/status").expect(200);
    expect(response.body.data).toMatchObject({ enabled: true, recipientsConfigured: 1, timezone: "Asia/Kolkata" });
    const forbiddenService = cron(); const forbiddenApp = createApp(environment, { adminAuthService: auth("fulfilment", []), cronService: forbiddenService, databaseReadinessProbe: () => true, logger: createLogger(environment) });
    await request(forbiddenApp).get("/api/v1/admin/automation/status").expect(403); expect(forbiddenService.status).not.toHaveBeenCalled();
  });
});
