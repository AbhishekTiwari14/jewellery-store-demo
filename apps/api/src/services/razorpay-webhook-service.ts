import { createHash } from "node:crypto";

import { ERROR_CODES, razorpayWebhookHeadersSchema, razorpayWebhookResultSchema, type RazorpayWebhookResult } from "@jewellery/contracts";
import { z } from "zod";

import { AppError } from "../errors/app-error.js";
import { BrandConfigRepository, type BrandConfigRepositoryPort } from "../repositories/brand-config-repository.js";
import { OrderRepository, type OrderRepositoryPort } from "../repositories/order-repository.js";
import { RazorpayWebhookRepository, type RazorpayWebhookRepositoryPort } from "../repositories/razorpay-webhook-repository.js";
import { RazorpayWebhookSignatureVerifier } from "./payment-provider.js";
import { PaymentSettlementService, type PaymentSettlementServicePort } from "./payment-settlement-service.js";

const entitySchema = z.object({
  amount: z.number().int().nonnegative().optional(),
  amount_paid: z.number().int().nonnegative().optional(),
  currency: z.literal("INR"),
  id: z.string().min(1),
  order_id: z.string().regex(/^order_[A-Za-z0-9]+$/).optional(),
}).passthrough();

const webhookSchema = z.object({
  event: z.string().min(1).max(100),
  payload: z.object({
    order: z.object({ entity: entitySchema }).optional(),
    payment: z.object({ entity: entitySchema }).optional(),
  }).passthrough(),
}).passthrough();

export interface RazorpayWebhookServicePort {
  process(rawBody: Buffer, headers: Readonly<{ eventId: string; signature: string }>): Promise<RazorpayWebhookResult>;
}

export class RazorpayWebhookService implements RazorpayWebhookServicePort {
  private readonly verifier: RazorpayWebhookSignatureVerifier | null;

  public constructor(
    webhookSecret: string | undefined,
    private readonly events: RazorpayWebhookRepositoryPort = new RazorpayWebhookRepository(),
    private readonly brands: BrandConfigRepositoryPort = new BrandConfigRepository(),
    private readonly orders: OrderRepositoryPort = new OrderRepository(),
    private readonly settlement: PaymentSettlementServicePort = new PaymentSettlementService(),
    private readonly now: () => Date = () => new Date(),
  ) {
    this.verifier = webhookSecret === undefined ? null : new RazorpayWebhookSignatureVerifier(webhookSecret);
  }

  public async process(rawBody: Buffer, headers: Readonly<{ eventId: string; signature: string }>): Promise<RazorpayWebhookResult> {
    if (this.verifier === null) throw new AppError({ code: ERROR_CODES.SERVICE_UNAVAILABLE, message: "Razorpay Test Mode webhooks are not configured.", statusCode: 503 });
    const headerResult = razorpayWebhookHeadersSchema.safeParse(headers);
    if (!headerResult.success) throw new AppError({ code: ERROR_CODES.BAD_REQUEST, message: "Required Razorpay webhook headers are missing or invalid.", statusCode: 400 });
    const validatedHeaders = headerResult.data;
    this.verifier.verify(rawBody, validatedHeaders.signature);

    let json: unknown;
    try { json = JSON.parse(rawBody.toString("utf8")); } catch (_error: unknown) {
      throw new AppError({ code: ERROR_CODES.BAD_REQUEST, message: "Razorpay webhook body is not valid JSON.", statusCode: 400 });
    }
    const payloadResult = webhookSchema.safeParse(json);
    if (!payloadResult.success) throw new AppError({ code: ERROR_CODES.BAD_REQUEST, message: "Razorpay webhook payload is invalid.", statusCode: 400 });
    const payload = payloadResult.data;
    const payloadHash = createHash("sha256").update(rawBody).digest("hex");
    const claim = await this.events.claim({ eventId: validatedHeaders.eventId, eventType: payload.event, now: this.now(), payloadHash });
    if (!claim.claimed) return razorpayWebhookResultSchema.parse({ duplicate: true, eventId: validatedHeaders.eventId, outcome: "ignored" });

    try {
      const supported = new Set(["order.paid", "payment.authorized", "payment.captured", "payment.failed"]);
      if (!supported.has(payload.event)) return await this.complete(validatedHeaders.eventId, "ignored");
      const payment = payload.payload.payment?.entity;
      const providerOrderId = payment?.order_id ?? payload.payload.order?.entity.id;
      if (providerOrderId === undefined || !/^order_[A-Za-z0-9]+$/.test(providerOrderId)) return await this.complete(validatedHeaders.eventId, "ignored");
      const brand = await this.brands.findActiveBrand();
      if (brand === null) return await this.complete(validatedHeaders.eventId, "ignored");
      const brandId = brand._id.toString();
      const order = await this.orders.findOrderByProviderOrderId(brandId, providerOrderId);
      if (order === null) return await this.complete(validatedHeaders.eventId, "ignored", brandId);
      const trustedAmount = payload.event === "order.paid" ? payload.payload.order?.entity.amount_paid : payment?.amount;
      if (trustedAmount !== order.totalPaise) throw new AppError({ code: ERROR_CODES.CONFLICT, message: "Razorpay webhook amount does not match the trusted order total.", statusCode: 409 });
      if (payload.event === "payment.authorized") return await this.complete(validatedHeaders.eventId, "pending", brandId);
      const paymentId = payment?.id;
      if (paymentId === undefined || !/^pay_[A-Za-z0-9]+$/.test(paymentId)) throw new AppError({ code: ERROR_CODES.BAD_REQUEST, message: "Razorpay webhook is missing a valid payment ID.", statusCode: 400 });
      const outcome = payload.event === "payment.failed" ? "failed" : "paid";
      await this.settlement.settle({ brandId, order, payment: { paymentReference: paymentId, paymentStatus: outcome } });
      return await this.complete(validatedHeaders.eventId, outcome, brandId);
    } catch (error: unknown) {
      await this.events.fail(validatedHeaders.eventId, error instanceof AppError ? error.code : "INTERNAL_ERROR");
      throw error;
    }
  }

  private async complete(eventId: string, outcome: "failed" | "ignored" | "paid" | "pending", brandId?: string): Promise<RazorpayWebhookResult> {
    await this.events.complete({ ...(brandId === undefined ? {} : { brandId }), eventId, now: this.now(), status: outcome === "ignored" ? "ignored" : "processed" });
    return razorpayWebhookResultSchema.parse({ duplicate: false, eventId, outcome });
  }
}
