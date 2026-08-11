import { createHmac } from "node:crypto";

import { Types } from "mongoose";
import { describe, expect, it, vi } from "vitest";

import type { BrandConfigRepositoryPort } from "../repositories/brand-config-repository.js";
import type { CheckoutOrderRecord, OrderRepositoryPort } from "../repositories/order-repository.js";
import type { RazorpayWebhookRepositoryPort } from "../repositories/razorpay-webhook-repository.js";
import type { PaymentSettlementServicePort } from "./payment-settlement-service.js";
import { RazorpayWebhookService } from "./razorpay-webhook-service.js";

const brandId = new Types.ObjectId();
const order: CheckoutOrderRecord = {
  _id: new Types.ObjectId().toString(), anonymousCartId: "c".repeat(32), brandId: brandId.toString(), checkoutFingerprint: "fingerprint", checkoutIdempotencyKey: "checkout_webhook_test", createdAt: new Date("2026-08-12T00:00:00Z"), currency: "INR", customerSnapshot: { email: "guest@example.test", name: "Guest", phone: "+919000000001" }, discountPaise: 0, fulfilmentStatus: "unfulfilled", items: [], orderNumber: "ORD-2026-WEBHOOK", paymentProvider: "razorpay_test", paymentProviderOrderId: "order_test123", paymentStatus: "pending", reservationExpiresAt: new Date("2026-08-12T00:15:00Z"), shippingPaise: 0, status: "payment_pending", subtotalPaise: 125_500, taxPaise: 0, totalPaise: 125_500,
};

function signed(body: Buffer): string { return createHmac("sha256", "webhook-secret").update(body).digest("hex"); }

function setup(claimed = true) {
  const events = { claim: vi.fn().mockResolvedValue({ claimed }), complete: vi.fn().mockResolvedValue(undefined), fail: vi.fn().mockResolvedValue(undefined) } as unknown as RazorpayWebhookRepositoryPort;
  const brands = { findActiveBrand: vi.fn().mockResolvedValue({ _id: brandId }) } as unknown as BrandConfigRepositoryPort;
  const orders = { findOrderByProviderOrderId: vi.fn().mockResolvedValue(order) } as unknown as OrderRepositoryPort;
  const settle = vi.fn().mockResolvedValue({ ...order, paymentStatus: "paid" });
  const settlement = { settle } as PaymentSettlementServicePort;
  return { events, service: new RazorpayWebhookService("webhook-secret", events, brands, orders, settlement, () => new Date("2026-08-12T00:01:00Z")), settle };
}

describe("RazorpayWebhookService", () => {
  it("settles a captured event from its trusted stored order amount", async () => {
    const fixture = setup();
    const raw = Buffer.from(JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { amount: 125_500, currency: "INR", id: "pay_test123", order_id: "order_test123" } } } }));
    await expect(fixture.service.process(raw, { eventId: "evt_capture", signature: signed(raw) })).resolves.toMatchObject({ duplicate: false, outcome: "paid" });
    expect(fixture.settle).toHaveBeenCalledWith(expect.objectContaining({ payment: { paymentReference: "pay_test123", paymentStatus: "paid" } }));
  });

  it("does not process a claimed event ID twice", async () => {
    const fixture = setup(false);
    const raw = Buffer.from(JSON.stringify({ event: "payment.failed", payload: { payment: { entity: { amount: 125_500, currency: "INR", id: "pay_test123", order_id: "order_test123" } } } }));
    await expect(fixture.service.process(raw, { eventId: "evt_duplicate", signature: signed(raw) })).resolves.toMatchObject({ duplicate: true, outcome: "ignored" });
    expect(fixture.settle).not.toHaveBeenCalled();
  });

  it("rejects a validly signed event whose amount differs from the server order", async () => {
    const fixture = setup();
    const raw = Buffer.from(JSON.stringify({ event: "payment.failed", payload: { payment: { entity: { amount: 1, currency: "INR", id: "pay_test123", order_id: "order_test123" } } } }));
    await expect(fixture.service.process(raw, { eventId: "evt_tampered", signature: signed(raw) })).rejects.toThrow("trusted order total");
    expect(fixture.settle).not.toHaveBeenCalled();
  });
});
