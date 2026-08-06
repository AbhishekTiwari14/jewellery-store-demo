import { ERROR_CODES } from "@jewellery/contracts";
import request from "supertest";
import { describe, expect, it } from "vitest";

import type { ApiEnvironment } from "./config/env.js";
import { createLogger } from "./lib/logger.js";
import { createApp } from "./app.js";

const testEnvironment: ApiEnvironment = {
  corsAllowedOrigins: ["https://store.example.test", "https://admin.example.test"],
  demoMode: false,
  logLevel: "silent",
  nodeEnvironment: "test",
  port: 4000,
  rateLimitMax: 1_000,
  rateLimitWindowMs: 60_000,
};

const testApp = createApp(testEnvironment, {
  enableTestRoutes: true,
  logger: createLogger(testEnvironment),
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

  it("reports readiness without connecting to a database", async () => {
    const response = await request(testApp).get("/api/v1/ready").expect(200);

    expect(response.body).toEqual({
      success: true,
      data: {
        service: "api",
        status: "ready",
      },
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

  it("reserves a raw-body Razorpay webhook without processing it", async () => {
    const response = await request(testApp)
      .post("/api/v1/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .send({ event: "payment.captured" })
      .expect(501);

    expect(response.body).toEqual({
      success: false,
      error: {
        code: ERROR_CODES.NOT_IMPLEMENTED,
        message: "Razorpay webhook processing is reserved for Step 25.",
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
    });

    await request(limitedApp).get("/api/v1/health").expect(200);
    const response = await request(limitedApp).get("/api/v1/health").expect(429);

    expect(response.body.error).toEqual({
      code: ERROR_CODES.RATE_LIMITED,
      message: "Too many requests. Please try again later.",
    });
  });
});
