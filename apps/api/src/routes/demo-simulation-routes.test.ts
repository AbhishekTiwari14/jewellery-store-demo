import type { AdminSessionView, DemoSimulationResult } from "@jewellery/contracts";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { createApp } from "../app.js";
import type { ApiEnvironment } from "../config/env.js";
import { createLogger } from "../lib/logger.js";
import type { AdminAuthenticatedPrincipal, AdminAuthServicePort } from "../services/admin-auth-service.js";
import type { DemoSimulationServicePort } from "../services/demo-simulation-service.js";

const baseEnvironment: ApiEnvironment = {
  corsAllowedOrigins: ["https://admin.example.test"], demoMode: true, paymentMode: "demo", logLevel: "silent", mongodbUri: "mongodb://127.0.0.1:27017/demo-route-test", nodeEnvironment: "test",
  orderAccessTokenSecret: "test-order-access-secret-with-at-least-32-characters", port: 4000, rateLimitMax: 1_000, rateLimitWindowMs: 60_000,
  storefrontUrl: "https://store.example.test", trustProxyHops: 0,
};
const session: AdminSessionView = { brand: { id: "507f1f77bcf86cd799439001", name: "Fixture Jewellery" }, expiresAt: "2026-08-12T00:00:00.000Z", permissions: ["demo.manage"], user: { email: "owner@example.test", id: "507f1f77bcf86cd799439002", name: "Owner", role: "owner" } };
const result: DemoSimulationResult = { counts: { carts: 10, checkouts: 7, failures: 1, purchases: 5, refunds: 0, repeatCustomers: 1, views: 35, visitors: 24 }, from: "2026-08-01", inventoryRiskItems: 0, reportIds: ["507f1f77bcf86cd799439099"], runId: "507f1f77bcf86cd799439098", scenario: "healthy_store", seed: "stable-seed", semanticChecksum: "a".repeat(64), to: "2026-08-01" };

function auth(role: "manager" | "owner", auditForbidden = vi.fn()): AdminAuthServicePort {
  const principal: AdminAuthenticatedPrincipal = { brandId: session.brand.id, brandName: session.brand.name, expiresAt: new Date(session.expiresAt), permissions: role === "owner" ? ["demo.manage"] : [], sessionId: "507f1f77bcf86cd799439003", user: { ...session.user, role } };
  return { authenticate: async () => principal, auditForbidden, login: async () => ({ opaqueToken: "a".repeat(43), session }), logout: async () => undefined, revokeOtherSessions: async () => 0, rotate: async () => ({ opaqueToken: "b".repeat(43), session }), toSessionView: () => session };
}

function service(): DemoSimulationServicePort {
  return { getStatus: vi.fn().mockResolvedValue({ demoMode: true, latestRun: null }), reset: vi.fn().mockResolvedValue({ analyticsEventsDeleted: 10, cartsDeleted: 2, customersDeleted: 2, inventoryAdjustmentsReversed: 0, ordersDeleted: 1, runsReset: 1 }), simulate: vi.fn().mockResolvedValue(result) };
}

describe("Demo Control Centre routes", () => {
  it("validates deterministic inputs and typed reset confirmation", async () => {
    const simulator = service();
    const app = createApp(baseEnvironment, { adminAuthService: auth("owner"), databaseReadinessProbe: () => true, demoSimulationService: simulator, logger: createLogger(baseEnvironment) });
    await request(app).get("/api/v1/admin/demo").expect(200).expect("Cache-Control", "no-store");
    await request(app).post("/api/v1/admin/demo/simulate").send({ from: "2026-08-01", scenario: "healthy_store", seed: "stable-seed", to: "2026-08-01" }).expect(201);
    expect(simulator.simulate).toHaveBeenCalledWith(expect.objectContaining({ brandId: session.brand.id }), { from: "2026-08-01", scenario: "healthy_store", seed: "stable-seed", to: "2026-08-01" });
    await request(app).post("/api/v1/admin/demo/simulate").send({ from: "2026-01-01", scenario: "unknown", seed: "x", to: "2026-08-01" }).expect(400);
    await request(app).post("/api/v1/admin/demo/reset").send({ confirmation: "reset" }).expect(400);
    await request(app).post("/api/v1/admin/demo/reset").send({ confirmation: "RESET DEMO DATA" }).expect(200);
  });

  it("is Owner-only and absent when DEMO_MODE is disabled", async () => {
    const auditForbidden = vi.fn(); const simulator = service();
    const managerApp = createApp(baseEnvironment, { adminAuthService: auth("manager", auditForbidden), databaseReadinessProbe: () => true, demoSimulationService: simulator, logger: createLogger(baseEnvironment) });
    await request(managerApp).get("/api/v1/admin/demo").expect(403);
    expect(auditForbidden).toHaveBeenCalledWith(expect.anything(), "demo.manage", expect.anything());
    const disabled = { ...baseEnvironment, demoMode: false };
    const disabledApp = createApp(disabled, { adminAuthService: auth("owner"), databaseReadinessProbe: () => true, demoSimulationService: simulator, logger: createLogger(disabled) });
    await request(disabledApp).get("/api/v1/admin/demo").expect(404);
  });
});
