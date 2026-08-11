import { adminAnalyticsDashboardSchema, adminInsightSchema, type AdminSessionView } from "@jewellery/contracts";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { createApp } from "../app.js";
import type { ApiEnvironment } from "../config/env.js";
import { createLogger } from "../lib/logger.js";
import type { AdminAnalyticsServicePort } from "../services/admin-analytics-service.js";
import type { AdminAuthenticatedPrincipal, AdminAuthServicePort } from "../services/admin-auth-service.js";
import type { AdminInsightServicePort } from "../services/admin-insight-service.js";

const environment: ApiEnvironment = {
  corsAllowedOrigins: ["https://admin.example.test"], demoMode: false, paymentMode: "demo", logLevel: "silent",
  mongodbUri: "mongodb://127.0.0.1:27017/analytics-route-test", nodeEnvironment: "test",
  orderAccessTokenSecret: "test-order-access-secret-with-at-least-32-characters", port: 4000,
  rateLimitMax: 1_000, rateLimitWindowMs: 60_000, storefrontUrl: "https://store.example.test", trustProxyHops: 0,
};

const sessionView: AdminSessionView = {
  brand: { id: "507f1f77bcf86cd799439011", name: "Fixture Jewellery" }, expiresAt: "2026-08-12T00:00:00.000Z",
  permissions: ["analytics.view", "analytics.backfill"],
  user: { email: "owner@example.test", id: "507f1f77bcf86cd799439013", name: "Owner", role: "owner" },
};

function principal(role: "fulfilment" | "manager" | "owner"): AdminAuthenticatedPrincipal {
  return {
    brandId: sessionView.brand.id, brandName: sessionView.brand.name, expiresAt: new Date(sessionView.expiresAt),
    permissions: role === "owner" ? ["analytics.view", "analytics.backfill"] : ["analytics.view"],
    sessionId: "507f1f77bcf86cd799439012", user: { ...sessionView.user, role },
  };
}

function auth(role: "fulfilment" | "manager" | "owner", auditForbidden = vi.fn()): AdminAuthServicePort {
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

const insight = adminInsightSchema.parse({
  comparisonPeriod: { current: { from: "2026-08-01", to: "2026-08-07" }, previous: { from: "2026-07-25", to: "2026-07-31" } },
  confidence: { basis: "One hundred product views support this rule.", level: "high", score: 0.9 }, generatedAt: "2026-08-08T00:00:00.000Z",
  id: "507f1f77bcf86cd799439099", insightKey: "high_views_low_cart:p1", observation: "Views are high and cart additions are low.",
  priority: "high", ruleId: "high_views_low_cart", status: "active", subject: { id: "p1", label: "Moon Ring", type: "product" },
  suggestedExperiments: ["Test clearer product sizing."], supportingNumbers: [{ key: "views", label: "Views", unit: "count", value: 100 }], title: "High interest is not reaching cart",
});

function insightService(): AdminInsightServicePort {
  return {
    generate: vi.fn().mockResolvedValue({ generated: [insight], generatedCount: 1 }),
    list: vi.fn().mockResolvedValue({ items: [insight], page: 1, pageSize: 20, totalItems: 1, totalPages: 1 }),
    setStatus: vi.fn().mockResolvedValue({ ...insight, status: "resolved" }),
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

describe("admin insight routes", () => {
  it("validates, generates, lists and updates explainable insights", async () => {
    const insights = insightService();
    const app = createApp(environment, { adminAuthService: auth("owner"), adminInsightService: insights, databaseReadinessProbe: () => true, logger: createLogger(environment) });
    const generated = await request(app).post("/api/v1/admin/insights/generate").send({ from: "2026-08-01", to: "2026-08-07" }).expect(200);
    expect(generated.body.data.generated[0]).toMatchObject({ ruleId: "high_views_low_cart", status: "active" });
    await request(app).get("/api/v1/admin/insights?status=active&page=1&pageSize=20").expect(200);
    await request(app).patch(`/api/v1/admin/insights/${insight.id}/status`).send({ status: "resolved" }).expect(200);
    expect(insights.setStatus).toHaveBeenCalledWith(expect.anything(), insight.id, "resolved");
    await request(app).patch(`/api/v1/admin/insights/${insight.id}/status`).send({ status: "acted_on" }).expect(400);
  });

  it("forbids roles without analytics permission", async () => {
    const auditForbidden = vi.fn();
    const insights = insightService();
    const app = createApp(environment, { adminAuthService: auth("fulfilment", auditForbidden), adminInsightService: insights, databaseReadinessProbe: () => true, logger: createLogger(environment) });
    await request(app).get("/api/v1/admin/insights?status=active&page=1&pageSize=20").expect(403);
    expect(insights.list).not.toHaveBeenCalled();
    expect(auditForbidden).toHaveBeenCalledWith(expect.anything(), "analytics.view", expect.anything());
  });
});
