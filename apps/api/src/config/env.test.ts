import { describe, expect, it } from "vitest";

import { parseEnvironment } from "./env.js";

describe("parseEnvironment", () => {
  it("parses and normalizes valid API configuration", () => {
    const result = parseEnvironment({
      CORS_ALLOWED_ORIGINS: "https://store.example.test/,https://admin.example.test",
      DEMO_MODE: "true",
      LOG_LEVEL: "debug",
      NODE_ENV: "production",
      PORT: "4100",
      RATE_LIMIT_MAX: "50",
      RATE_LIMIT_WINDOW_MS: "30000",
    });

    expect(result).toEqual({
      corsAllowedOrigins: ["https://store.example.test", "https://admin.example.test"],
      demoMode: true,
      logLevel: "debug",
      nodeEnvironment: "production",
      port: 4100,
      rateLimitMax: 50,
      rateLimitWindowMs: 30_000,
    });
  });

  it.each([
    [{ PORT: "0" }, "PORT"],
    [{ DEMO_MODE: "yes" }, "DEMO_MODE"],
    [{ CORS_ALLOWED_ORIGINS: "javascript:alert(1)" }, "CORS_ALLOWED_ORIGINS"],
  ])("rejects invalid environment input", (input, expectedField) => {
    expect(() => parseEnvironment(input)).toThrow(expectedField);
  });
});
