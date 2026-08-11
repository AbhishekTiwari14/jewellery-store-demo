import { createHmac } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import { RazorpayPaymentProvider, RazorpayWebhookSignatureVerifier } from "./payment-provider.js";

const request = { amountPaise: 125_500, currency: "INR" as const, demoOutcome: "pending" as const, orderId: "507f1f77bcf86cd799439011", orderNumber: "ORD-2026-TEST" };

describe("RazorpayPaymentProvider", () => {
  it("creates a Test Mode order using only the trusted server amount", async () => {
    const fetchRequest = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ amount: request.amountPaise, currency: "INR", entity: "order", id: "order_test123", receipt: request.orderNumber, status: "created" }), { status: 200 }));
    const provider = new RazorpayPaymentProvider({ keyId: "rzp_test_public123", keySecret: "secret" }, fetchRequest);
    await expect(provider.process(request)).resolves.toEqual({ paymentReference: "order_test123", paymentStatus: "pending", providerOrderId: "order_test123" });
    const call = fetchRequest.mock.calls[0];
    expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({ amount: 125_500, currency: "INR", notes: { internal_order_id: request.orderId } });
    expect(call?.[1]?.headers).toMatchObject({ Authorization: `Basic ${Buffer.from("rzp_test_public123:secret").toString("base64")}` });
  });

  it("verifies checkout and raw webhook signatures and rejects tampering", () => {
    const provider = new RazorpayPaymentProvider({ keyId: "rzp_test_public123", keySecret: "secret" }, vi.fn<typeof fetch>());
    const checkoutSignature = createHmac("sha256", "secret").update("order_test123|pay_test123").digest("hex");
    expect(() => provider.verifyCheckoutResponse?.({ paymentId: "pay_test123", providerOrderId: "order_test123", signature: checkoutSignature })).not.toThrow();
    expect(() => provider.verifyCheckoutResponse?.({ paymentId: "pay_changed", providerOrderId: "order_test123", signature: checkoutSignature })).toThrow("invalid");
    const raw = Buffer.from('{"event":"payment.captured"}');
    const webhook = new RazorpayWebhookSignatureVerifier("webhook-secret");
    const webhookSignature = createHmac("sha256", "webhook-secret").update(raw).digest("hex");
    expect(() => webhook.verify(raw, webhookSignature)).not.toThrow();
    expect(() => webhook.verify(Buffer.from("{}"), webhookSignature)).toThrow("invalid");
  });

  it("refuses live keys", () => {
    expect(() => new RazorpayPaymentProvider({ keyId: "rzp_live_public123", keySecret: "secret" })).toThrow("Test Mode");
  });
});
