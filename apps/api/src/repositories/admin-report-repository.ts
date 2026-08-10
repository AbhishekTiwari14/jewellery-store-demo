import type { AdminReportListQuery, ReportGenerationStatus, ReportSnapshot, ReportType } from "@jewellery/contracts";
import { Types } from "mongoose";

import { ReportModel } from "../models/index.js";

export type AdminReportRecord = Readonly<{
  _id: Types.ObjectId;
  createdAt: Date;
  errorMessage?: string | null;
  generatedAt?: Date | null;
  periodEnd: Date;
  periodStart: Date;
  snapshot?: ReportSnapshot | null;
  status: ReportGenerationStatus;
  type: ReportType;
  updatedAt: Date;
  version: number;
}>;

export interface AdminReportRepositoryPort {
  beginGeneration(brandId: string, type: ReportType, period: Readonly<{ from: string; to: string }>): Promise<Readonly<{ record: AdminReportRecord; shouldGenerate: boolean }>>;
  beginRegeneration(brandId: string, reportId: string): Promise<AdminReportRecord | null>;
  complete(brandId: string, reportId: string, version: number, snapshot: ReportSnapshot, generatedAt: Date): Promise<AdminReportRecord | null>;
  fail(brandId: string, reportId: string, version: number, errorMessage: string): Promise<void>;
  findById(brandId: string, reportId: string): Promise<AdminReportRecord | null>;
  list(brandId: string, query: AdminReportListQuery): Promise<Readonly<{ items: readonly AdminReportRecord[]; totalItems: number }>>;
  setDeliveryStatus(brandId: string, reportId: string, status: "pending" | "sent" | "failed", deliveredAt: Date | null): Promise<void>;
}

function day(dayValue: string): Date { return new Date(`${dayValue}T00:00:00.000Z`); }

export class AdminReportRepository implements AdminReportRepositoryPort {
  public async beginGeneration(brandId: string, type: ReportType, period: Readonly<{ from: string; to: string }>) {
    const filter = { brandId: new Types.ObjectId(brandId), periodEnd: day(period.to), periodStart: day(period.from), type };
    const result = await ReportModel.updateOne(filter, {
      $setOnInsert: { ...filter, errorMessage: null, generatedAt: null, snapshot: null, status: "generating", version: 1 },
    }, { runValidators: true, upsert: true }).exec();
    const record = await ReportModel.findOne(filter).lean<AdminReportRecord>().exec();
    if (record === null) throw new Error("Report generation upsert did not return a record.");
    return { record, shouldGenerate: result.upsertedCount === 1 };
  }

  public async beginRegeneration(brandId: string, reportId: string): Promise<AdminReportRecord | null> {
    return ReportModel.findOneAndUpdate(
      { _id: new Types.ObjectId(reportId), brandId: new Types.ObjectId(brandId) },
      { $inc: { version: 1 }, $set: { deliveredAt: null, deliveryStatus: "not_requested", errorMessage: null, status: "generating" } },
      { new: true, runValidators: true },
    ).lean<AdminReportRecord>().exec();
  }

  public async complete(brandId: string, reportId: string, version: number, snapshot: ReportSnapshot, generatedAt: Date): Promise<AdminReportRecord | null> {
    return ReportModel.findOneAndUpdate(
      { _id: new Types.ObjectId(reportId), brandId: new Types.ObjectId(brandId), version },
      { $set: { errorMessage: null, generatedAt, snapshot, status: "ready" } },
      { new: true, runValidators: true },
    ).lean<AdminReportRecord>().exec();
  }

  public async fail(brandId: string, reportId: string, version: number, errorMessage: string): Promise<void> {
    await ReportModel.updateOne(
      { _id: new Types.ObjectId(reportId), brandId: new Types.ObjectId(brandId), version },
      { $set: { errorMessage, status: "failed" } },
      { runValidators: true },
    ).exec();
  }

  public async findById(brandId: string, reportId: string): Promise<AdminReportRecord | null> {
    return ReportModel.findOne({ _id: new Types.ObjectId(reportId), brandId: new Types.ObjectId(brandId) }).lean<AdminReportRecord>().exec();
  }

  public async list(brandId: string, query: AdminReportListQuery) {
    const filter = { brandId: new Types.ObjectId(brandId), ...(query.status === undefined ? {} : { status: query.status }), ...(query.type === undefined ? {} : { type: query.type }) };
    const [items, totalItems] = await Promise.all([
      ReportModel.find(filter).sort({ periodEnd: -1, createdAt: -1 }).skip((query.page - 1) * query.pageSize).limit(query.pageSize).lean<AdminReportRecord[]>().exec(),
      ReportModel.countDocuments(filter),
    ]);
    return { items, totalItems };
  }

  public async setDeliveryStatus(brandId: string, reportId: string, status: "pending" | "sent" | "failed", deliveredAt: Date | null): Promise<void> {
    await ReportModel.updateOne(
      { _id: new Types.ObjectId(reportId), brandId: new Types.ObjectId(brandId) },
      { $set: { deliveredAt, deliveryStatus: status } },
      { runValidators: true },
    ).exec();
  }
}
