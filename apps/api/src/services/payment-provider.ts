import {
  ERROR_CODES,
  demoPaymentOutcomeSchema,
  type DemoPaymentOutcome,
} from "@jewellery/contracts";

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
}>;

export interface PaymentProvider {
  process(input: PaymentRequest): Promise<PaymentResult>;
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
