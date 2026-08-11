import { Types } from "mongoose";

import { ERROR_CODES } from "@jewellery/contracts";
import { AppError } from "../errors/app-error.js";
import { RazorpayWebhookEventModel } from "../models/index.js";

type Claim = Readonly<{ claimed: boolean }>;
export interface RazorpayWebhookRepositoryPort {
  claim(input: Readonly<{ eventId: string; eventType: string; now: Date; payloadHash: string }>): Promise<Claim>;
  complete(input: Readonly<{ brandId?: string; eventId: string; now: Date; status: "ignored" | "processed" }>): Promise<void>;
  fail(eventId: string, errorCode: string): Promise<void>;
}

function duplicate(error: unknown): boolean { return typeof error === "object" && error !== null && "code" in error && error.code === 11_000; }

export class RazorpayWebhookRepository implements RazorpayWebhookRepositoryPort {
  public async claim(input: Readonly<{ eventId: string; eventType: string; now: Date; payloadHash: string }>): Promise<Claim> {
    try {
      await RazorpayWebhookEventModel.create({ eventId: input.eventId, eventType: input.eventType, payloadHash: input.payloadHash, receivedAt: input.now, status: "processing" });
      return { claimed: true };
    } catch (error: unknown) {
      if (!duplicate(error)) throw error;
    }
    const existing = await RazorpayWebhookEventModel.findOne({ eventId: input.eventId }).select("payloadHash status").lean<{ payloadHash: string; status: string }>();
    if (existing === null) throw new Error("Razorpay webhook event disappeared after duplicate detection.");
    if (existing.payloadHash !== input.payloadHash) throw new AppError({ code: ERROR_CODES.CONFLICT, message: "Razorpay webhook event ID was reused with different content.", statusCode: 409 });
    if (existing.status !== "failed") return { claimed: false };
    const retry = await RazorpayWebhookEventModel.updateOne({ eventId: input.eventId, status: "failed" }, { $inc: { attempts: 1 }, $set: { errorCode: null, eventType: input.eventType, status: "processing" } }, { runValidators: true });
    return { claimed: retry.modifiedCount === 1 };
  }

  public async complete(input: Readonly<{ brandId?: string; eventId: string; now: Date; status: "ignored" | "processed" }>): Promise<void> {
    await RazorpayWebhookEventModel.updateOne({ eventId: input.eventId, status: "processing" }, { $set: { ...(input.brandId === undefined ? {} : { brandId: new Types.ObjectId(input.brandId) }), errorCode: null, processedAt: input.now, status: input.status } }, { runValidators: true });
  }

  public async fail(eventId: string, errorCode: string): Promise<void> {
    await RazorpayWebhookEventModel.updateOne({ eventId, status: "processing" }, { $set: { errorCode: errorCode.slice(0, 100), status: "failed" } }, { runValidators: true });
  }
}
