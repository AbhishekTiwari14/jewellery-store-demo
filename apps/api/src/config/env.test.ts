import { describe, expect, it } from "vitest";

import { parseEnvironment } from "./env.js";

describe("parseEnvironment", () => {
  it("parses and normalizes valid API configuration", () => {
    const result = parseEnvironment({
      CORS_ALLOWED_ORIGINS:
        "https://store.example.test/,https://admin.example.test,https://store.example.test",
      DEMO_MODE: "true",
      LOG_LEVEL: "debug",
      MONGODB_URI: "mongodb+srv://demo.example.test/jewellery",
      NODE_ENV: "production",
      PORT: "4100",
      RATE_LIMIT_MAX: "50",
      RATE_LIMIT_WINDOW_MS: "30000",
      TRUST_PROXY_HOPS: "2",
    });

    expect(result).toEqual({
      corsAllowedOrigins: ["https://store.example.test", "https://admin.example.test"],
      demoMode: true,
      logLevel: "debug",
      mongodbUri: "mongodb+srv://demo.example.test/jewellery",
      nodeEnvironment: "production",
      port: 4100,
      rateLimitMax: 50,
      rateLimitWindowMs: 30_000,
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
    expect(result.mongodbUri).toBe(
      "mongodb://127.0.0.1:27017/jewellery-commerce-demo",
    );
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
});
