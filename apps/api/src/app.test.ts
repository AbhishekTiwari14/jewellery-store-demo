import { ERROR_CODES } from "@jewellery/contracts";
import {
  DEFAULT_STOREFRONT_CONTENT,
  createDefaultStorefrontMerchandising,
  type BrandConfig,
} from "@jewellery/config";
import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";

import type { ApiEnvironment } from "./config/env.js";
import { createLogger } from "./lib/logger.js";
import { razorpayRawBodyParser } from "./middleware/razorpay-raw-body.js";
import { createApp } from "./app.js";

const testEnvironment: ApiEnvironment = {
  corsAllowedOrigins: ["https://store.example.test", "https://admin.example.test"],
  demoMode: false,
  paymentMode: "demo",
  logLevel: "silent",
  mongodbUri: "mongodb://127.0.0.1:27017/jewellery-test",
  nodeEnvironment: "test",
  orderAccessTokenSecret: "test-order-access-secret-with-at-least-32-characters",
  port: 4000,
  rateLimitMax: 1_000,
  rateLimitWindowMs: 60_000,
  storefrontUrl: "https://store.example.test",
  trustProxyHops: 0,
};

const testBrandConfig: BrandConfig = {
  brandId: "brand-test-id",
  contact: {
    email: "care@example.test",
    phone: "+919000000001",
  },
  content: DEFAULT_STOREFRONT_CONTENT,
  currency: "INR",
  features: {
    analyticsEnabled: true,
    discountCodesEnabled: true,
    orderTrackingEnabled: true,
    searchEnabled: true,
  },
  locale: "en-IN",
  name: "Replaceable Brand",
  tagline: "A configurable storefront.",
  theme: {
    accentColour: "#B8894A",
    backgroundColour: "#FAF7F2",
    bodyFontFamily: "Inter",
    headingFontFamily: "Georgia",
    primaryColour: "#241B18",
    secondaryColour: "#E9DED2",
    textColour: "#332925",
  },
  timezone: "Asia/Kolkata",
};
const testMerchandisingConfig = createDefaultStorefrontMerchandising({
  announcement: testBrandConfig.content.announcement,
  contact: testBrandConfig.contact,
});

const testApp = createApp(testEnvironment, {
  databaseReadinessProbe: () => true,
  enableTestRoutes: true,
  loadBrandConfig: async () => testBrandConfig,
  loadStorefrontMerchandising: async () => testMerchandisingConfig,
  logger: createLogger(testEnvironment),
  razorpayWebhookService: { process: async (_rawBody, headers) => ({ duplicate: false, eventId: headers.eventId, outcome: "paid" }) },
});

describe("API foundation", () => {
  it("returns a versioned health envelope and request ID", async () => {
    const response = await request(testApp).get("/api/v1/health").expect(200);

    expect(response.headers["x-request-id"]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.body).toEqual({
      success: true,
      data: {
        service: "api",
        status: "ok",
      },
    });
  });

  it("keeps the Step 1 health path as a compatibility alias", async () => {
    const response = await request(testApp).get("/health").expect(200);

    expect(response.body.data.status).toBe("ok");
  });

  it("reports readiness when MongoDB is connected", async () => {
    const response = await request(testApp).get("/api/v1/ready").expect(200);

    expect(response.body).toEqual({
      success: true,
      data: {
        service: "api",
        status: "ready",
      },
    });
  });

  it("returns validated public storefront configuration", async () => {
    const response = await request(testApp)
      .get("/api/v1/brand-config")
      .expect(200);

    expect(response.body).toEqual({
      data: {
        brand: testBrandConfig,
        demoMode: false,
        merchandising: testMerchandisingConfig,
        paymentMode: "demo",
      },
      success: true,
    });
  });

  it("validates brand configuration query input", async () => {
    const response = await request(testApp)
      .get("/api/v1/brand-config?unexpected=true")
      .expect(400);

    expect(response.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
  });

  it("reports service unavailable when MongoDB is disconnected", async () => {
    const unavailableApp = createApp(testEnvironment, {
      databaseReadinessProbe: () => false,
      logger: createLogger(testEnvironment),
    });
    const response = await request(unavailableApp)
      .get("/api/v1/ready")
      .expect(503);

    expect(response.body.error).toEqual({
      code: ERROR_CODES.SERVICE_UNAVAILABLE,
      message: "The API is not ready to serve database-backed requests.",
    });
  });

  it("returns the validation envelope for unexpected query input", async () => {
    const response = await request(testApp)
      .get("/api/v1/health?unexpected=true")
      .expect(400);

    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    expect(response.body.error.details.location).toBe("query");
  });

  it("rejects analytics event names outside the client allowlist", async () => {
    const response = await request(testApp)
      .post("/api/v1/analytics/events")
      .send({
        anonymousId: "9f1522d4-29d7-4c08-af84-8aa0a3808498",
        eventId: "8c14c6d7-f43e-4fc5-93bf-09bddf89bcc2",
        name: "Order Completed",
        properties: { totalPaise: 1 },
        sessionId: "71c47b0f-f25e-40d6-a7ea-41a0dce16fab",
      })
      .expect(400);

    expect(response.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
  });

  it("returns the standard not-found envelope", async () => {
    const response = await request(testApp).get("/api/v1/unknown").expect(404);

    expect(response.body).toEqual({
      success: false,
      error: {
        code: ERROR_CODES.NOT_FOUND,
        message: "Route GET /api/v1/unknown was not found.",
      },
    });
  });

  it("converts an intentional asynchronous AppError", async () => {
    const response = await request(testApp)
      .get("/api/v1/__test__/app-error")
      .expect(409);

    expect(response.body).toEqual({
      success: false,
      error: {
        code: ERROR_CODES.CONFLICT,
        details: { reason: "intentional-test-error" },
        message: "Intentional AppError for middleware verification.",
      },
    });
  });

  it("rejects origins outside the explicit CORS allowlist", async () => {
    const response = await request(testApp)
      .get("/api/v1/health")
      .set("Origin", "https://attacker.example.test")
      .expect(403);

    expect(response.body.error.code).toBe(ERROR_CODES.FORBIDDEN);
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("allows configured CORS origins", async () => {
    const response = await request(testApp)
      .get("/api/v1/health")
      .set("Origin", "https://store.example.test")
      .expect(200);

    expect(response.headers["access-control-allow-origin"]).toBe(
      "https://store.example.test",
    );
  });

  it("applies the configured reverse-proxy hop count", () => {
    const proxyAwareApp = createApp(
      { ...testEnvironment, trustProxyHops: 2 },
      { logger: createLogger(testEnvironment) },
    );

    expect(proxyAwareApp.get("trust proxy")).toBe(2);
  });

  it("parses Razorpay JSON as an unmodified Buffer", async () => {
    const bodyProbeApp = express();

    bodyProbeApp.post(
      "/webhook",
      razorpayRawBodyParser,
      (probeRequest, probeResponse) => {
        const rawBody: unknown = probeRequest.body;

        probeResponse.status(200).json({
          isBuffer: Buffer.isBuffer(rawBody),
          text: Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : null,
        });
      },
    );

    const payload = JSON.stringify({ event: "payment.captured" });
    const response = await request(bodyProbeApp)
      .post("/webhook")
      .set("Content-Type", "application/json")
      .send(payload)
      .expect(200);

    expect(response.body).toEqual({ isBuffer: true, text: payload });
  });

  it("passes the raw Razorpay body and headers to the webhook service", async () => {
    const response = await request(testApp)
      .post("/api/v1/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .set("x-razorpay-event-id", "evt_test")
      .set("x-razorpay-signature", "a".repeat(64))
      .send({ event: "payment.captured" })
      .expect(200);

    expect(response.body).toEqual({
      success: true,
      data: { duplicate: false, eventId: "evt_test", outcome: "paid" },
    });
  });

  it("enforces the Razorpay raw-body size limit", async () => {
    const response = await request(testApp)
      .post("/api/v1/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ payload: "x".repeat(262_144) }))
      .expect(413);

    expect(response.body.error).toEqual({
      code: ERROR_CODES.PAYLOAD_TOO_LARGE,
      message: "Request body exceeds the allowed size.",
    });
  });

  it("reports the allowed method for the reserved Razorpay webhook", async () => {
    const response = await request(testApp)
      .get("/api/v1/webhooks/razorpay")
      .expect("Allow", "POST")
      .expect(405);

    expect(response.body).toEqual({
      success: false,
      error: {
        code: ERROR_CODES.METHOD_NOT_ALLOWED,
        message:
          "Method GET is not allowed for /api/v1/webhooks/razorpay.",
      },
    });
  });

  it("rejects malformed JSON with a safe error envelope", async () => {
    const response = await request(testApp)
      .post("/api/v1/unknown")
      .set("Content-Type", "application/json")
      .send('{"broken"')
      .expect(400);

    expect(response.body.error).toEqual({
      code: ERROR_CODES.BAD_REQUEST,
      message: "Request body contains malformed JSON.",
    });
  });

  it("enforces the JSON body size limit", async () => {
    const response = await request(testApp)
      .post("/api/v1/unknown")
      .send({ payload: "x".repeat(1_048_576) })
      .expect(413);

    expect(response.body.error).toEqual({
      code: ERROR_CODES.PAYLOAD_TOO_LARGE,
      message: "Request body exceeds the allowed size.",
    });
  });

  it("enforces the API rate limit through the standard envelope", async () => {
    const limitedEnvironment: ApiEnvironment = {
      ...testEnvironment,
      rateLimitMax: 1,
    };
    const limitedApp = createApp(limitedEnvironment, {
      logger: createLogger(limitedEnvironment),
      razorpayWebhookService: { process: async (_rawBody, headers) => ({ duplicate: false, eventId: headers.eventId, outcome: "ignored" }) },
    });

    await request(limitedApp).get("/api/v1/health").expect(200);
    const response = await request(limitedApp).get("/api/v1/health").expect(429);

    expect(response.body.error).toEqual({
      code: ERROR_CODES.RATE_LIMITED,
      message: "Too many requests. Please try again later.",
    });
  });

  it("rate limits the reserved Razorpay webhook", async () => {
    const limitedEnvironment: ApiEnvironment = {
      ...testEnvironment,
      rateLimitMax: 1,
    };
    const limitedApp = createApp(limitedEnvironment, {
      logger: createLogger(limitedEnvironment),
      razorpayWebhookService: { process: async (_rawBody, headers) => ({ duplicate: false, eventId: headers.eventId, outcome: "ignored" }) },
    });

    await request(limitedApp)
      .post("/api/v1/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .send({ event: "payment.captured" })
      .expect(200);
    const response = await request(limitedApp)
      .post("/api/v1/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .send({ event: "payment.captured" })
      .expect(429);

    expect(response.body.error).toEqual({
      code: ERROR_CODES.RATE_LIMITED,
      message: "Too many requests. Please try again later.",
    });
  });
});
