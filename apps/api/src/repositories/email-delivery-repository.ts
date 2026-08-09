import { Types } from "mongoose";

import { EmailDeliveryModel } from "../models/index.js";

export type EmailDeliveryType = "order_confirmation" | "payment_failure";
export type EmailProviderName = "console" | "resend" | "test";

export interface EmailDeliveryRepositoryPort {
  claim(input: Readonly<{
    brandId: string;
    idempotencyKey: string;
    now: Date;
    orderId: string;
    provider: EmailProviderName;
    recipientHash: string;
    type: EmailDeliveryType;
  }>): Promise<boolean>;
  markFailed(input: Readonly<{
    brandId: string;
    errorCode: string;
    idempotencyKey: string;
    now: Date;
  }>): Promise<void>;
  markSent(input: Readonly<{
    brandId: string;
    idempotencyKey: string;
    now: Date;
    providerMessageId: string;
  }>): Promise<void>;
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11_000
  );
}

export class EmailDeliveryRepository implements EmailDeliveryRepositoryPort {
  public async claim(
    input: Readonly<{
      brandId: string;
      idempotencyKey: string;
      now: Date;
      orderId: string;
      provider: EmailProviderName;
      recipientHash: string;
      type: EmailDeliveryType;
    }>,
  ): Promise<boolean> {
    try {
      await EmailDeliveryModel.create({
        attemptCount: 1,
        brandId: new Types.ObjectId(input.brandId),
        idempotencyKey: input.idempotencyKey,
        lastAttemptAt: input.now,
        orderId: new Types.ObjectId(input.orderId),
        provider: input.provider,
        recipientHash: input.recipientHash,
        status: "pending",
        type: input.type,
      });
      return true;
    } catch (error: unknown) {
      if (isDuplicateKeyError(error)) return false;
      throw error;
    }
  }

  public async markFailed(
    input: Readonly<{
      brandId: string;
      errorCode: string;
      idempotencyKey: string;
      now: Date;
    }>,
  ): Promise<void> {
    await EmailDeliveryModel.updateOne(
      {
        brandId: new Types.ObjectId(input.brandId),
        idempotencyKey: input.idempotencyKey,
        status: "pending",
      },
      {
        $set: {
          errorCode: input.errorCode,
          lastAttemptAt: input.now,
          status: "failed",
        },
      },
    ).exec();
  }

  public async markSent(
    input: Readonly<{
      brandId: string;
      idempotencyKey: string;
      now: Date;
      providerMessageId: string;
    }>,
  ): Promise<void> {
    await EmailDeliveryModel.updateOne(
      {
        brandId: new Types.ObjectId(input.brandId),
        idempotencyKey: input.idempotencyKey,
        status: "pending",
      },
      {
        $set: {
          errorCode: null,
          lastAttemptAt: input.now,
          providerMessageId: input.providerMessageId,
          sentAt: input.now,
          status: "sent",
        },
      },
    ).exec();
  }
}
