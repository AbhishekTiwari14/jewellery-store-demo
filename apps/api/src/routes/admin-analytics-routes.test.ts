import { adminAnalyticsDashboardSchema, type AdminSessionView } from "@jewellery/contracts";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { createApp } from "../app.js";
import type { ApiEnvironment } from "../config/env.js";
import { createLogger } from "../lib/logger.js";
import type { AdminAnalyticsServicePort } from "../services/admin-analytics-service.js";
import type { AdminAuthenticatedPrincipal, AdminAuthServicePort } from "../services/admin-auth-service.js";

const environment: ApiEnvironment = {
  corsAllowedOrigins: ["https://admin.example.test"], demoMode: false, logLevel: "silent",
  mongodbUri: "mongodb://127.0.0.1:27017/analytics-route-test", nodeEnvironment: "test",
  orderAccessTokenSecret: "test-order-access-secret-with-at-least-32-characters", port: 4000,
  rateLimitMax: 1_000, rateLimitWindowMs: 60_000, storefrontUrl: "https://store.example.test", trustProxyHops: 0,
};

const sessionView: AdminSessionView = {
  brand: { id: "507f1f77bcf86cd799439011", name: "Fixture Jewellery" }, expiresAt: "2026-08-12T00:00:00.000Z",
  permissions: ["analytics.view", "analytics.backfill"],
  user: { email: "owner@example.test", id: "507f1f77bcf86cd799439013", name: "Owner", role: "owner" },
};

function principal(role: "manager" | "owner"): AdminAuthenticatedPrincipal {
  return {
    brandId: sessionView.brand.id, brandName: sessionView.brand.name, expiresAt: new Date(sessionView.expiresAt),
    permissions: role === "owner" ? ["analytics.view", "analytics.backfill"] : ["analytics.view"],
    sessionId: "507f1f77bcf86cd799439012", user: { ...sessionView.user, role },
  };
}

function auth(role: "manager" | "owner", auditForbidden = vi.fn()): AdminAuthServicePort {
  const active = principal(role);
  return {
    authenticate: async () => active,
    auditForbidden,
    login: async () => ({ opaqueToken: "a".repeat(43), session: { ...sessionView, permissions: [...active.permissions], user: active.user } }),
    logout: async () => undefined,
    revokeOtherSessions: async () => 0,
    rotate: async () => ({ opaqueToken: "b".repeat(43), session: sessionView }),
    toSessionView: () => sessionView,
  };
}

const dashboard = adminAnalyticsDashboardSchema.parse({
  breakdowns: { collections: [], devices: [], products: [], sources: [] }, daily: [], funnel: [
    { count: 0, definition: "sessions", key: "sessions", label: "Sessions", ratePercent: 0 },
    { count: 0, definition: "views", key: "product_views", label: "Product views", ratePercent: 0 },
    { count: 0, definition: "cart", key: "cart_adds", label: "Cart", ratePercent: 0 },
    { count: 0, definition: "checkout", key: "checkouts", label: "Checkout", ratePercent: 0 },
    { count: 0, definition: "orders", key: "orders", label: "Orders", ratePercent: 0 },
  ], generatedAt: "2026-08-10T12:00:00.000Z", hasData: false,
  metrics: ["sessions", "views", "cart_adds", "checkouts", "orders", "revenue_paise", "aov_paise", "conversion_percent"].map((key) => ({ changePercent: 0, definition: key, key, label: key, previousValue: 0, unit: key.includes("paise") ? "currency_paise" : key.includes("percent") ? "percent" : "count", value: 0 })),
  previousRange: { from: "2026-08-01", to: "2026-08-09" }, range: { from: "2026-08-10", to: "2026-08-10" }, timezone: "Asia/Kolkata",
});

function service(): AdminAnalyticsServicePort {
  return {
    backfill: vi.fn().mockResolvedValue({ daysProcessed: 1, from: "2026-08-10", to: "2026-08-10" }),
    getDashboard: vi.fn().mockResolvedValue(dashboard),
  };
}

describe("admin analytics routes", () => {
  it("validates dates and returns the analytics dashboard", async () => {
    const analytics = service();
    const app = createApp(environment, { adminAnalyticsService: analytics, adminAuthService: auth("owner"), databaseReadinessProbe: () => true, logger: createLogger(environment) });
    const response = await request(app).get("/api/v1/admin/analytics?from=2026-08-10&to=2026-08-10").expect(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.body.data.timezone).toBe("Asia/Kolkata");
    expect(analytics.getDashboard).toHaveBeenCalledWith(expect.objectContaining({ brandId: sessionView.brand.id }), { from: "2026-08-10", to: "2026-08-10" });
    await request(app).get("/api/v1/admin/analytics?from=bad&to=2026-08-10").expect(400);
  });

  it("allows owner backfill and forbids manager backfill", async () => {
    const ownerService = service();
    const ownerApp = createApp(environment, { adminAnalyticsService: ownerService, adminAuthService: auth("owner"), databaseReadinessProbe: () => true, logger: createLogger(environment) });
    await request(ownerApp).post("/api/v1/admin/analytics/backfill").send({ from: "2026-08-10", to: "2026-08-10" }).expect(200);
    expect(ownerService.backfill).toHaveBeenCalledOnce();

    const auditForbidden = vi.fn();
    const managerService = service();
    const managerApp = createApp(environment, { adminAnalyticsService: managerService, adminAuthService: auth("manager", auditForbidden), databaseReadinessProbe: () => true, logger: createLogger(environment) });
    await request(managerApp).post("/api/v1/admin/analytics/backfill").send({ from: "2026-08-10", to: "2026-08-10" }).expect(403);
    expect(managerService.backfill).not.toHaveBeenCalled();
    expect(auditForbidden).toHaveBeenCalledWith(expect.anything(), "analytics.backfill", expect.anything());
  });
});
