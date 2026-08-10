import type { AdminDiscountInput, AdminDiscountListQuery, ProductCategory } from "@jewellery/contracts";
import mongoose, { type ClientSession, Types } from "mongoose";
import { CouponClaimModel, DiscountModel } from "../models/index.js";

export type DiscountRecord = Readonly<{
  _id: Types.ObjectId; active: boolean; claimedCount: number; code: string; createdAt: Date; deletedAt?: Date | null;
  description: string; discountType: "fixed" | "percentage"; expiresAt?: Date | null; fixedAmountPaise?: number | null;
  maximumDiscountPaise?: number | null; minimumOrderPaise: number; name: string; percentageBps?: number | null; redeemedCount: number;
  restrictions: Readonly<{ categories: ProductCategory[]; collectionIds: Types.ObjectId[]; productIds: Types.ObjectId[] }>;
  startsAt?: Date | null; updatedAt: Date; usageLimit?: number | null;
}>;
export type CouponClaimRecord = Readonly<{ code: string; discountId: Types.ObjectId; discountPaise: number; status: "active" | "committed" | "released" }>;

export interface DiscountRepositoryPort {
  archive(brandId: string, discountId: string, now: Date): Promise<boolean>;
  claim(input: Readonly<{ brandId: string; checkoutIdempotencyKey: string; code: string; discountId: string; discountPaise: number; now: Date }>): Promise<Readonly<{ changed: boolean; claim: CouponClaimRecord }>>;
  commitClaim(brandId: string, checkoutIdempotencyKey: string, now: Date): Promise<boolean>;
  create(brandId: string, input: AdminDiscountInput): Promise<DiscountRecord>;
  findByCode(brandId: string, code: string): Promise<DiscountRecord | null>;
  findById(brandId: string, discountId: string): Promise<DiscountRecord | null>;
  findClaim(brandId: string, checkoutIdempotencyKey: string): Promise<CouponClaimRecord | null>;
  list(brandId: string, query: AdminDiscountListQuery): Promise<Readonly<{ items: readonly DiscountRecord[]; totalItems: number }>>;
  releaseClaim(brandId: string, checkoutIdempotencyKey: string, now: Date): Promise<boolean>;
  update(brandId: string, discountId: string, input: AdminDiscountInput): Promise<DiscountRecord | null>;
}

function documentInput(input: AdminDiscountInput) {
  return { active: input.active, code: input.code, description: input.description, discountType: input.discountType,
    expiresAt: input.expiresAt === undefined ? null : new Date(input.expiresAt), fixedAmountPaise: input.fixedAmountPaise ?? null,
    maximumDiscountPaise: input.maximumDiscountPaise ?? null, minimumOrderPaise: input.minimumOrderPaise, name: input.name,
    percentageBps: input.percentageBps ?? null, restrictions: { categories: input.restrictions.categories,
      collectionIds: input.restrictions.collectionIds.map((id) => new Types.ObjectId(id)), productIds: input.restrictions.productIds.map((id) => new Types.ObjectId(id)) },
    startsAt: input.startsAt === undefined ? null : new Date(input.startsAt), usageLimit: input.usageLimit ?? null };
}
const escapedRegex = (value: string) => new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

export class DiscountRepository implements DiscountRepositoryPort {
  public async list(brandId: string, query: AdminDiscountListQuery) {
    const filter = { brandId: new Types.ObjectId(brandId), deletedAt: null, ...(query.active === undefined ? {} : { active: query.active }),
      ...(query.q === undefined ? {} : { $or: [{ code: escapedRegex(query.q) }, { name: escapedRegex(query.q) }] }) };
    const [items, totalItems] = await Promise.all([DiscountModel.find(filter).sort({ updatedAt: -1 }).skip((query.page - 1) * query.pageSize).limit(query.pageSize).lean<DiscountRecord[]>(), DiscountModel.countDocuments(filter)]);
    return { items, totalItems };
  }
  public async findById(brandId: string, discountId: string) { return DiscountModel.findOne({ _id: new Types.ObjectId(discountId), brandId: new Types.ObjectId(brandId), deletedAt: null }).lean<DiscountRecord>(); }
  public async findByCode(brandId: string, code: string) { return DiscountModel.findOne({ brandId: new Types.ObjectId(brandId), code, deletedAt: null }).lean<DiscountRecord>(); }
  public async create(brandId: string, input: AdminDiscountInput) { return (await DiscountModel.create({ ...documentInput(input), brandId: new Types.ObjectId(brandId), claimedCount: 0, redeemedCount: 0 })).toObject<DiscountRecord>(); }
  public async update(brandId: string, discountId: string, input: AdminDiscountInput) { return DiscountModel.findOneAndUpdate({ _id: new Types.ObjectId(discountId), brandId: new Types.ObjectId(brandId), deletedAt: null }, { $set: documentInput(input) }, { new: true, runValidators: true }).lean<DiscountRecord>(); }
  public async archive(brandId: string, discountId: string, now: Date) { return (await DiscountModel.updateOne({ _id: new Types.ObjectId(discountId), brandId: new Types.ObjectId(brandId), deletedAt: null }, { $set: { active: false, deletedAt: now } })).modifiedCount === 1; }
  public async findClaim(brandId: string, checkoutIdempotencyKey: string) { return CouponClaimModel.findOne({ brandId: new Types.ObjectId(brandId), checkoutIdempotencyKey }).lean<CouponClaimRecord>(); }

  public async claim(input: Readonly<{ brandId: string; checkoutIdempotencyKey: string; code: string; discountId: string; discountPaise: number; now: Date }>) {
    const existing = await this.findClaim(input.brandId, input.checkoutIdempotencyKey);
    if (existing !== null) return { changed: false, claim: existing };
    return this.withTransaction(async (session) => {
      const discountId = new Types.ObjectId(input.discountId); const brandId = new Types.ObjectId(input.brandId);
      const discount = await DiscountModel.findOneAndUpdate({ _id: discountId, active: true, brandId, deletedAt: null,
        $or: [{ usageLimit: null }, { $expr: mongoose.trusted({ $lt: ["$claimedCount", "$usageLimit"] }) }] }, { $inc: { claimedCount: 1 } }, { new: true, session }).lean<DiscountRecord>();
      if (discount === null) throw new Error("COUPON_CLAIM_UNAVAILABLE");
      const [claim] = await CouponClaimModel.create([{ brandId, checkoutIdempotencyKey: input.checkoutIdempotencyKey, code: input.code,
        discountId, discountPaise: input.discountPaise, status: "active" }], { session });
      if (claim === undefined) throw new Error("Coupon claim was not created.");
      return { changed: true, claim: claim.toObject<CouponClaimRecord>() };
    });
  }
  public async releaseClaim(brandId: string, checkoutIdempotencyKey: string, now: Date) { return this.settleClaim(brandId, checkoutIdempotencyKey, now, "released"); }
  public async commitClaim(brandId: string, checkoutIdempotencyKey: string, now: Date) { return this.settleClaim(brandId, checkoutIdempotencyKey, now, "committed"); }
  private async settleClaim(brand: string, key: string, now: Date, target: "committed" | "released") {
    return this.withTransaction(async (session) => {
      const claim = await CouponClaimModel.findOneAndUpdate({ brandId: new Types.ObjectId(brand), checkoutIdempotencyKey: key, status: "active" }, { $set: target === "committed" ? { committedAt: now, status: target } : { releasedAt: now, status: target } }, { new: true, session }).lean<CouponClaimRecord>();
      if (claim === null) return false;
      await DiscountModel.updateOne({ _id: claim.discountId }, target === "committed" ? { $inc: { redeemedCount: 1 } } : { $inc: { claimedCount: -1 } }, { session });
      return true;
    });
  }
  private async withTransaction<T>(operation: (session: ClientSession) => Promise<T>): Promise<T> {
    const session = await mongoose.startSession(); let result: T | undefined;
    try { await session.withTransaction(async () => { result = await operation(session); }); } finally { await session.endSession(); }
    if (result === undefined) throw new Error("Discount transaction completed without a result."); return result;
  }
}
