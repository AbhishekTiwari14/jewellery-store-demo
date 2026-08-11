import { Writable } from "node:stream";

import { describe, expect, it } from "vitest";

import type { ApiEnvironment } from "../config/env.js";
import { createLogger } from "./logger.js";

const environment: ApiEnvironment = { corsAllowedOrigins: ["http://localhost:3000"], demoMode: true, logLevel: "info", mongodbUri: "mongodb://127.0.0.1:27017/test", nodeEnvironment: "development", orderAccessTokenSecret: "development-order-token-secret-32-characters", paymentMode: "demo", port: 4000, rateLimitMax: 100, rateLimitWindowMs: 60_000, storefrontUrl: "http://localhost:3000", trustProxyHops: 0 };

describe("API logger", () => {
  it("redacts credentials, session material and payment secrets", async () => {
    let output = "";
    const destination = new Writable({ write(chunk, _encoding, callback) { output += chunk.toString(); callback(); } });
    const logger = createLogger(environment, destination);
    logger.info({ config: { apiSecret: "cloud-secret", keySecret: "payment-secret", webhookSecret: "hook-secret" }, req: { body: { password: "owner-password", razorpaySignature: "signature" }, headers: { authorization: "Bearer secret", cookie: "admin_session=secret" } }, session: { token: "opaque-token", tokenHash: "hash" } }, "redaction test");
    await new Promise<void>((resolve) => destination.end(resolve));
    expect(output).not.toContain("cloud-secret");
    expect(output).not.toContain("payment-secret");
    expect(output).not.toContain("owner-password");
    expect(output).not.toContain("opaque-token");
    expect(output).toContain("[Redacted]");
  });
});
