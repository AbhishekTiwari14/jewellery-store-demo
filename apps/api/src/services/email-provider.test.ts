import { describe, expect, it, vi } from "vitest";

import { createLogger } from "../lib/logger.js";
import type { ApiEnvironment } from "../config/env.js";
import {
  ConsoleEmailProvider,
  ResendEmailProvider,
  type EmailMessage,
} from "./email-provider.js";

const environment: ApiEnvironment = {
  corsAllowedOrigins: ["https://store.example.test"],
  demoMode: true,
  paymentMode: "demo",
  logLevel: "silent",
  mongodbUri: "mongodb://127.0.0.1:27017/jewellery-test",
  nodeEnvironment: "test",
  orderAccessTokenSecret: "test-order-access-secret-with-at-least-32-characters",
  port: 4000,
  rateLimitMax: 100,
  rateLimitWindowMs: 60_000,
  storefrontUrl: "https://store.example.test",
  trustProxyHops: 0,
};

const message: EmailMessage = {
  attachments: [{ contentBase64: "JVBERi0xLjc=", contentType: "application/pdf", filename: "report.pdf" }],
  html: "<p>Order confirmed</p>",
  idempotencyKey: "order_confirmation/507f1f77bcf86cd799439011",
  subject: "Order confirmed",
  text: "Order confirmed",
  to: "customer@example.test",
};

describe("email providers", () => {
  it("provides deterministic safe console message IDs", async () => {
    const provider = new ConsoleEmailProvider(createLogger(environment));

    await expect(provider.send(message)).resolves.toEqual({
      messageId: expect.stringMatching(/^console-[a-f0-9]{24}$/),
    });
  });

  it("sends Resend's required payload and idempotency header", async () => {
    const fetchImplementation = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: "resend-message-1" }), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      }),
    );
    const provider = new ResendEmailProvider({
      apiKey: "re_test_key",
      fetchImplementation,
      fromEmail: "orders@example.test",
    });

    await expect(provider.send(message)).resolves.toEqual({
      messageId: "resend-message-1",
    });
    expect(fetchImplementation).toHaveBeenCalledWith(
      "https://api.resend.com/emails",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer re_test_key",
          "Idempotency-Key": message.idempotencyKey,
        }),
        method: "POST",
      }),
    );
    const request = fetchImplementation.mock.calls[0]?.[1];
    expect(JSON.parse(String(request?.body))).toMatchObject({
      attachments: [{ content: "JVBERi0xLjc=", filename: "report.pdf" }],
    });
  });

  it("rejects non-successful Resend responses without leaking response bodies", async () => {
    const provider = new ResendEmailProvider({
      apiKey: "re_test_key",
      fetchImplementation: vi.fn().mockResolvedValue(
        new Response("sensitive provider detail", { status: 401 }),
      ),
      fromEmail: "orders@example.test",
    });

    await expect(provider.send(message)).rejects.toThrow(
      "Resend rejected email delivery with HTTP 401.",
    );
  });
});
