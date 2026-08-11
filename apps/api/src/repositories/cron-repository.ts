import type { CronBrandResult, CronRunError, CronRunStatus, CronRunSummary } from "@jewellery/contracts";
import { Types } from "mongoose";

import { BrandModel, CronRunModel, MetricRollupModel } from "../models/index.js";

export type CronBrand = Readonly<{
  brandId: string;
  name: string;
  reportRecipientsCount: number;
  timezone: string;
}>;

export type CronRunRecord = Readonly<{
  _id: Types.ObjectId;
  brandResults: readonly CronBrandResult[];
  completedAt?: Date | null;
  errors: readonly CronRunError[];
  runKey: Date;
  startedAt: Date;
  status: CronRunStatus;
  summary: CronRunSummary;
}>;

type StoredCronRun = Readonly<Omit<CronRunRecord, "brandResults" | "errors"> & {
  brandResults: readonly Readonly<Omit<CronBrandResult, "brandId"> & { brandId: Types.ObjectId }>[];
  runErrors: readonly Readonly<Omit<CronRunError, "brandId"> & { brandId: Types.ObjectId | null }>[];
}>;

export interface CronRepositoryPort {
  claim(runKey: string, startedAt: Date, emptySummary: CronRunSummary): Promise<Readonly<{ record: CronRunRecord; shouldRun: boolean }>>;
  complete(runId: string, input: Readonly<{ brandResults: readonly CronBrandResult[]; completedAt: Date; errors: readonly CronRunError[]; status: CronRunStatus; summary: CronRunSummary }>): Promise<CronRunRecord>;
  findBrand(brandId: string): Promise<CronBrand | null>;
  findLatestForBrand(brandId: string): Promise<CronRunRecord | null>;
  isRollupComplete(brandId: string, day: string): Promise<boolean>;
  listBrands(): Promise<readonly CronBrand[]>;
}

function dayDate(day: string): Date { return new Date(`${day}T00:00:00.000Z`); }
function duplicateKey(error: unknown): boolean { return typeof error === "object" && error !== null && "code" in error && error.code === 11_000; }
function normalize(record: StoredCronRun): CronRunRecord {
  const { runErrors, ...values } = record;
  return {
    ...values,
    brandResults: record.brandResults.map((result) => ({ ...result, brandId: result.brandId.toString() })),
    errors: runErrors.map((error) => ({ ...error, brandId: error.brandId?.toString() ?? null })),
  };
}

export class CronRepository implements CronRepositoryPort {
  public async claim(runKey: string, startedAt: Date, emptySummary: CronRunSummary): Promise<Readonly<{ record: CronRunRecord; shouldRun: boolean }>> {
    try {
      const record = await CronRunModel.create({ brandResults: [], runErrors: [], runKey: dayDate(runKey), startedAt, status: "running", summary: emptySummary });
      return { record: normalize(record.toObject<StoredCronRun>()), shouldRun: true };
    } catch (error: unknown) {
      if (!duplicateKey(error)) throw error;
      const record = await CronRunModel.findOne({ runKey: dayDate(runKey) }).lean<StoredCronRun>().exec();
      if (record === null) throw new Error("A duplicate cron run could not be reloaded.");
      return { record: normalize(record), shouldRun: false };
    }
  }

  public async complete(runId: string, input: Readonly<{ brandResults: readonly CronBrandResult[]; completedAt: Date; errors: readonly CronRunError[]; status: CronRunStatus; summary: CronRunSummary }>): Promise<CronRunRecord> {
    const record = await CronRunModel.findOneAndUpdate(
      { _id: new Types.ObjectId(runId), status: "running" },
      { $set: { brandResults: input.brandResults, completedAt: input.completedAt, runErrors: input.errors, status: input.status, summary: input.summary } },
      { new: true, runValidators: true },
    ).lean<StoredCronRun>().exec();
    if (record === null) throw new Error("Running cron summary could not be completed.");
    return normalize(record);
  }

  public async findLatestForBrand(brandId: string): Promise<CronRunRecord | null> {
    const objectId = new Types.ObjectId(brandId);
    const record = await CronRunModel.findOne({ $or: [{ "brandResults.brandId": objectId }, { "runErrors.brandId": null }] }).sort({ startedAt: -1 }).lean<StoredCronRun>().exec();
    return record === null ? null : normalize(record);
  }

  public async findBrand(brandId: string): Promise<CronBrand | null> {
    const brand = await BrandModel.findOne({ _id: new Types.ObjectId(brandId), deletedAt: null }).select("name reportRecipients timezone").lean<Readonly<{ _id: Types.ObjectId; name: string; reportRecipients: readonly string[]; timezone: string }>>().exec();
    return brand === null ? null : { brandId: brand._id.toString(), name: brand.name, reportRecipientsCount: brand.reportRecipients.length, timezone: brand.timezone };
  }

  public async isRollupComplete(brandId: string, day: string): Promise<boolean> {
    return (await MetricRollupModel.exists({ brandId: new Types.ObjectId(brandId), day: dayDate(day), metricKey: "rollup_complete" })) !== null;
  }

  public async listBrands(): Promise<readonly CronBrand[]> {
    const brands = await BrandModel.find({ deletedAt: null }).select("name reportRecipients timezone").sort({ _id: 1 }).lean<readonly Readonly<{ _id: Types.ObjectId; name: string; reportRecipients: readonly string[]; timezone: string }>[]>().exec();
    return brands.map((brand) => ({ brandId: brand._id.toString(), name: brand.name, reportRecipientsCount: brand.reportRecipients.length, timezone: brand.timezone }));
  }
}
