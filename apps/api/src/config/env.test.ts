import { describe, expect, it } from "vitest";

import { parseEnvironment } from "./env.js";

describe("parseEnvironment", () => {
  it("parses and normalizes valid API configuration", () => {
    const result = parseEnvironment({
      CORS_ALLOWED_ORIGINS:
        "https://store.example.test/,https://admin.example.test,https://store.example.test",
      CRON_SECRET: "production-cron-secret-at-least-16",
      DEMO_MODE: "true",
      DEMO_OWNER_PASSWORD: "private-owner-password-123",
      LOG_LEVEL: "debug",
      MIXPANEL_TOKEN: "mixpanel-test-token",
      MONGODB_URI: "mongodb+srv://demo.example.test/jewellery",
      NODE_ENV: "production",
      ORDER_ACCESS_TOKEN_SECRET: "production-order-access-secret-at-least-32-characters",
      PORT: "4100",
      RATE_LIMIT_MAX: "50",
      RATE_LIMIT_WINDOW_MS: "30000",
      RESEND_API_KEY: "re_test_key",
      RESEND_FROM_EMAIL: "orders@example.test",
      STOREFRONT_URL: "https://store.example.test",
      TRUST_PROXY_HOPS: "2",
    });

    expect(result).toEqual({
      corsAllowedOrigins: ["https://store.example.test", "https://admin.example.test"],
      cronSecret: "production-cron-secret-at-least-16",
      demoMode: true,
      demoOwnerPassword: "private-owner-password-123",
      paymentMode: "demo",
      logLevel: "debug",
      mixpanelToken: "mixpanel-test-token",
      mongodbUri: "mongodb+srv://demo.example.test/jewellery",
      nodeEnvironment: "production",
      orderAccessTokenSecret:
        "production-order-access-secret-at-least-32-characters",
      port: 4100,
      rateLimitMax: 50,
      rateLimitWindowMs: 30_000,
      resendApiKey: "re_test_key",
      resendFromEmail: "orders@example.test",
      storefrontUrl: "https://store.example.test",
      trustProxyHops: 2,
    });
  });

  it("uses localhost origins only when production configuration is not required", () => {
    const result = parseEnvironment({ NODE_ENV: "development" });

    expect(result.corsAllowedOrigins).toEqual([
      "http://localhost:3000",
      "http://localhost:3001",
    ]);
    expect(result.trustProxyHops).toBe(0);
    expect(result.storefrontUrl).toBe("http://localhost:3000");
    expect(result.orderAccessTokenSecret).toContain("development-only");
    expect(result.mongodbUri).toBe(
      "mongodb://127.0.0.1:27017/jewellery-commerce-demo",
    );
    expect(result.port).toBe(4000);
  });

  it("requires the container platform to supply PORT in production", () => {
    expect(() =>
      parseEnvironment({
        CORS_ALLOWED_ORIGINS: "https://store.example.test",
        CRON_SECRET: "production-cron-secret-at-least-16",
        MONGODB_URI: "mongodb://127.0.0.1:27017/test",
        NODE_ENV: "production",
        ORDER_ACCESS_TOKEN_SECRET:
          "production-order-access-secret-at-least-32-characters",
        STOREFRONT_URL: "https://store.example.test",
        TRUST_PROXY_HOPS: "1",
      }),
    ).toThrow("PORT must be supplied by the production container platform.");
  });

  it("requires an explicit CORS allowlist in production", () => {
    expect(() =>
      parseEnvironment({
        MONGODB_URI: "mongodb://127.0.0.1:27017/test",
        NODE_ENV: "production",
        TRUST_PROXY_HOPS: "0",
      }),
    ).toThrow("CORS_ALLOWED_ORIGINS must be set explicitly in production.");
  });

  it("requires a strong cron secret in production", () => {
    expect(() => parseEnvironment({ CRON_SECRET: "too-short" })).toThrow("CRON_SECRET");
    expect(() => parseEnvironment({ CORS_ALLOWED_ORIGINS: "https://store.example.test", MONGODB_URI: "mongodb://127.0.0.1:27017/test", NODE_ENV: "production", ORDER_ACCESS_TOKEN_SECRET: "production-order-access-secret-at-least-32-characters", STOREFRONT_URL: "https://store.example.test", TRUST_PROXY_HOPS: "0" })).toThrow("CRON_SECRET must be set explicitly in production.");
  });

  it("requires an explicit proxy hop count in production", () => {
    expect(() =>
      parseEnvironment({
        CORS_ALLOWED_ORIGINS: "https://store.example.test",
        MONGODB_URI: "mongodb://127.0.0.1:27017/test",
        NODE_ENV: "production",
      }),
    ).toThrow("TRUST_PROXY_HOPS must be set explicitly in production.");
  });

  it("requires an explicit MongoDB URI in production", () => {
    expect(() =>
      parseEnvironment({
        CORS_ALLOWED_ORIGINS: "https://store.example.test",
        NODE_ENV: "production",
        TRUST_PROXY_HOPS: "0",
      }),
    ).toThrow("MONGODB_URI must be set explicitly in production.");
  });

  it.each([
    "https://*.example.test",
    "https://user:secret@store.example.test",
    "https://store.example.test/catalogue",
    "https://store.example.test?source=admin",
    "https://store.example.test#settings",
  ])("rejects a non-origin CORS value: %s", (corsOrigin) => {
    expect(() =>
      parseEnvironment({ CORS_ALLOWED_ORIGINS: corsOrigin }),
    ).toThrow("CORS_ALLOWED_ORIGINS");
  });

  it.each([
    [{ PORT: "0" }, "PORT"],
    [{ DEMO_MODE: "yes" }, "DEMO_MODE"],
    [{ CORS_ALLOWED_ORIGINS: "javascript:alert(1)" }, "CORS_ALLOWED_ORIGINS"],
    [{ MONGODB_URI: "https://database.example.test" }, "MONGODB_URI"],
    [{ TRUST_PROXY_HOPS: "-1" }, "TRUST_PROXY_HOPS"],
    [{ TRUST_PROXY_HOPS: "11" }, "TRUST_PROXY_HOPS"],
  ])("rejects invalid environment input", (input, expectedField) => {
    expect(() => parseEnvironment(input)).toThrow(expectedField);
  });

  it("requires paired Resend configuration", () => {
    expect(() => parseEnvironment({ RESEND_API_KEY: "re_test" })).toThrow(
      "RESEND_FROM_EMAIL",
    );
    expect(() =>
      parseEnvironment({ RESEND_FROM_EMAIL: "orders@example.test" }),
    ).toThrow("RESEND_API_KEY");
  });

  it("requires a private owner password for production demo deployments", () => {
    expect(() => parseEnvironment({ CORS_ALLOWED_ORIGINS: "https://store.example.test", CRON_SECRET: "production-cron-secret-at-least-16", DEMO_MODE: "true", MONGODB_URI: "mongodb://127.0.0.1:27017/test", NODE_ENV: "production", ORDER_ACCESS_TOKEN_SECRET: "production-order-access-secret-at-least-32-characters", STOREFRONT_URL: "https://store.example.test", TRUST_PROXY_HOPS: "0" })).toThrow("DEMO_OWNER_PASSWORD");
  });

  it("requires complete Test Mode Razorpay credentials and rejects live keys", () => {
    expect(() => parseEnvironment({ PAYMENT_MODE: "razorpay_test" })).toThrow("Razorpay Test Mode credentials");
    expect(() => parseEnvironment({ PAYMENT_MODE: "razorpay_test", RAZORPAY_KEY_ID: "rzp_live_key", RAZORPAY_KEY_SECRET: "test-secret-at-least-16", RAZORPAY_WEBHOOK_SECRET: "webhook-secret-at-least-16" })).toThrow("Test Mode");
    expect(parseEnvironment({ PAYMENT_MODE: "razorpay_test", RAZORPAY_KEY_ID: "rzp_test_key123", RAZORPAY_KEY_SECRET: "test-secret-at-least-16", RAZORPAY_WEBHOOK_SECRET: "webhook-secret-at-least-16" })).toMatchObject({ paymentMode: "razorpay_test", razorpayKeyId: "rzp_test_key123" });
  });

  it("requires complete Cloudinary credentials", () => {
    expect(() => parseEnvironment({ CLOUDINARY_CLOUD_NAME: "demo-cloud" })).toThrow("CLOUDINARY_CLOUD_NAME");
    expect(parseEnvironment({ CLOUDINARY_API_KEY: "key", CLOUDINARY_API_SECRET: "secret", CLOUDINARY_CLOUD_NAME: "demo-cloud" })).toMatchObject({ cloudinaryApiKey: "key", cloudinaryApiSecret: "secret", cloudinaryCloudName: "demo-cloud" });
  });

  it("requires secure order-link settings explicitly in production", () => {
    expect(() =>
      parseEnvironment({
        CORS_ALLOWED_ORIGINS: "https://store.example.test",
        MONGODB_URI: "mongodb://127.0.0.1:27017/test",
        NODE_ENV: "production",
        TRUST_PROXY_HOPS: "0",
      }),
    ).toThrow("ORDER_ACCESS_TOKEN_SECRET");
  });
});
