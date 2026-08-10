import type { ReportDeliveryKind, ReportDeliveryStatus } from "@jewellery/contracts";
import { Types } from "mongoose";

import { ReportDeliveryModel } from "../models/index.js";
import type { EmailProviderName } from "./email-delivery-repository.js";

export type ReportDeliveryRecord = Readonly<{
  _id: Types.ObjectId;
  attemptedAt: Date;
  attemptNumber: number;
  errorCode?: string | null;
  kind: ReportDeliveryKind;
  provider: EmailProviderName;
  providerMessageId?: string | null;
  recipientHash: string;
  sentAt?: Date | null;
  status: ReportDeliveryStatus;
}>;

type ClaimInput = Readonly<{
  brandId: string;
  idempotencyKey: string;
  kind: ReportDeliveryKind;
  now: Date;
  provider: EmailProviderName;
  recipientHash: string;
  reportId: string;
  reportVersion: number;
}>;

export interface ReportDeliveryRepositoryPort {
  claim(input: ClaimInput): Promise<Readonly<{ claimed: boolean; record: ReportDeliveryRecord }>>;
  list(brandId: string, reportId: string): Promise<readonly ReportDeliveryRecord[]>;
  markFailed(brandId: string, deliveryId: string, errorCode: string): Promise<ReportDeliveryRecord>;
  markSent(brandId: string, deliveryId: string, providerMessageId: string, sentAt: Date): Promise<ReportDeliveryRecord>;
}

function duplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11_000;
}

export class ReportDeliveryRepository implements ReportDeliveryRepositoryPort {
  public async claim(input: ClaimInput): Promise<Readonly<{ claimed: boolean; record: ReportDeliveryRecord }>> {
    const filter = {
      brandId: new Types.ObjectId(input.brandId),
      idempotencyKey: input.idempotencyKey,
      recipientHash: input.recipientHash,
      reportId: new Types.ObjectId(input.reportId),
    };
    try {
      const attemptNumber = (await ReportDeliveryModel.countDocuments({ brandId: filter.brandId, reportId: filter.reportId })) + 1;
      const record = await ReportDeliveryModel.create({ ...filter, attemptedAt: input.now, attemptNumber, kind: input.kind, provider: input.provider, reportVersion: input.reportVersion, status: "pending" });
      return { claimed: true, record: record.toObject<ReportDeliveryRecord>() };
    } catch (error: unknown) {
      if (!duplicateKey(error)) throw error;
      const existing = await ReportDeliveryModel.findOne(filter).lean<ReportDeliveryRecord>().exec();
      if (existing === null) throw new Error("A duplicate report delivery could not be reloaded.");
      return { claimed: false, record: existing };
    }
  }

  public async list(brandId: string, reportId: string): Promise<readonly ReportDeliveryRecord[]> {
    return ReportDeliveryModel.find({ brandId: new Types.ObjectId(brandId), reportId: new Types.ObjectId(reportId) })
      .sort({ attemptedAt: -1, attemptNumber: -1 })
      .lean<ReportDeliveryRecord[]>()
      .exec();
  }

  public async markFailed(brandId: string, deliveryId: string, errorCode: string): Promise<ReportDeliveryRecord> {
    const record = await ReportDeliveryModel.findOneAndUpdate(
      { _id: new Types.ObjectId(deliveryId), brandId: new Types.ObjectId(brandId), status: "pending" },
      { $set: { errorCode, status: "failed" } },
      { new: true, runValidators: true },
    ).lean<ReportDeliveryRecord>().exec();
    if (record === null) throw new Error("Pending report delivery could not be marked failed.");
    return record;
  }

  public async markSent(brandId: string, deliveryId: string, providerMessageId: string, sentAt: Date): Promise<ReportDeliveryRecord> {
    const record = await ReportDeliveryModel.findOneAndUpdate(
      { _id: new Types.ObjectId(deliveryId), brandId: new Types.ObjectId(brandId), status: "pending" },
      { $set: { errorCode: null, providerMessageId, sentAt, status: "sent" } },
      { new: true, runValidators: true },
    ).lean<ReportDeliveryRecord>().exec();
    if (record === null) throw new Error("Pending report delivery could not be marked sent.");
    return record;
  }
}
