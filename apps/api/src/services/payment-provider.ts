import {
  ERROR_CODES,
  demoPaymentOutcomeSchema,
  type DemoPaymentOutcome,
} from "@jewellery/contracts";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

import { AppError } from "../errors/app-error.js";

export type PaymentRequest = Readonly<{
  amountPaise: number;
  currency: "INR";
  demoOutcome: DemoPaymentOutcome;
  orderId: string;
  orderNumber: string;
}>;

export type PaymentResult = Readonly<{
  paymentReference: string;
  paymentStatus: "cancelled" | "failed" | "paid" | "pending";
  providerOrderId?: string;
}>;

export interface PaymentProvider {
  createClientAction?(providerOrderId: string, amountPaise: number, currency: "INR"): Readonly<{ amountPaise: number; currency: "INR"; keyId: string; orderId: string; provider: "razorpay_test" }>;
  process(input: PaymentRequest): Promise<PaymentResult>;
  verifyCheckoutResponse?(input: Readonly<{ paymentId: string; providerOrderId: string; signature: string }>): void;
}

export class DemoPaymentProvider implements PaymentProvider {
  public constructor(private readonly demoMode: boolean) {}

  public async process(input: PaymentRequest): Promise<PaymentResult> {
    if (!this.demoMode) {
      throw new AppError({
        code: ERROR_CODES.SERVICE_UNAVAILABLE,
        message: "Demo payments are available only when DEMO_MODE=true.",
        statusCode: 503,
      });
    }

    const outcome = demoPaymentOutcomeSchema.parse(input.demoOutcome);
    const paymentStatus = {
      cancel: "cancelled",
      failure: "failed",
      pending: "pending",
      success: "paid",
    }[outcome] as PaymentResult["paymentStatus"];

    return {
      paymentReference: `DEMO-${input.orderId}-${outcome}`,
      paymentStatus,
    };
  }
}

const razorpayOrderSchema = z.object({
  amount: z.number().int().positive(),
  currency: z.literal("INR"),
  entity: z.literal("order"),
  id: z.string().regex(/^order_[A-Za-z0-9]+$/),
  receipt: z.string(),
  status: z.enum(["created", "attempted", "paid"]),
}).passthrough();

function verifyHmac(message: string | Buffer, signature: string, secret: string): boolean {
  const expected = createHmac("sha256", secret).update(message).digest();
  let received: Buffer;
  try { received = Buffer.from(signature, "hex"); } catch { return false; }
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export class RazorpayPaymentProvider implements PaymentProvider {
  public constructor(
    private readonly config: Readonly<{ keyId: string; keySecret: string }>,
    private readonly fetchRequest: typeof fetch = fetch,
  ) {
    if (!/^rzp_test_[A-Za-z0-9]+$/.test(config.keyId)) throw new Error("RazorpayPaymentProvider requires a Test Mode key ID.");
  }

  public async process(input: PaymentRequest): Promise<PaymentResult> {
    if (!Number.isSafeInteger(input.amountPaise) || input.amountPaise <= 0) throw new Error("Razorpay order amount must be a positive integer number of paise.");
    const receipt = input.orderNumber.slice(0, 40);
    let response: Response;
    try {
      response = await this.fetchRequest("https://api.razorpay.com/v1/orders", {
        body: JSON.stringify({ amount: input.amountPaise, currency: input.currency, notes: { internal_order_id: input.orderId }, receipt }),
        headers: { Authorization: `Basic ${Buffer.from(`${this.config.keyId}:${this.config.keySecret}`).toString("base64")}`, "Content-Type": "application/json" },
        method: "POST",
        signal: AbortSignal.timeout(15_000),
      });
    } catch (_error: unknown) {
      throw new AppError({ code: ERROR_CODES.SERVICE_UNAVAILABLE, message: "Razorpay Test Mode could not be reached.", statusCode: 502 });
    }
    if (!response.ok) throw new AppError({ code: ERROR_CODES.SERVICE_UNAVAILABLE, message: `Razorpay Test Mode order creation returned HTTP ${response.status}.`, statusCode: 502 });
    const order = razorpayOrderSchema.parse(await response.json());
    if (order.amount !== input.amountPaise || order.currency !== input.currency || order.receipt !== receipt) throw new Error("Razorpay returned an order that does not match the trusted checkout amount.");
    return { paymentReference: order.id, paymentStatus: "pending", providerOrderId: order.id };
  }

  public createClientAction(providerOrderId: string, amountPaise: number, currency: "INR") {
    return { amountPaise, currency, keyId: this.config.keyId, orderId: providerOrderId, provider: "razorpay_test" as const };
  }

  public verifyCheckoutResponse(input: Readonly<{ paymentId: string; providerOrderId: string; signature: string }>): void {
    if (!verifyHmac(`${input.providerOrderId}|${input.paymentId}`, input.signature, this.config.keySecret)) throw new AppError({ code: ERROR_CODES.UNAUTHORIZED, message: "Razorpay checkout signature is invalid.", statusCode: 401 });
  }
}

export class RazorpayWebhookSignatureVerifier {
  public constructor(private readonly secret: string) {}
  public verify(rawBody: Buffer, signature: string): void {
    if (!verifyHmac(rawBody, signature, this.secret)) throw new AppError({ code: ERROR_CODES.UNAUTHORIZED, message: "Razorpay webhook signature is invalid.", statusCode: 401 });
  }
}
