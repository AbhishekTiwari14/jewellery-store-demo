import { ERROR_CODES, type ProductCategory } from "@jewellery/contracts";
import { AppError } from "../errors/app-error.js";
import { DiscountRepository, type DiscountRecord, type DiscountRepositoryPort } from "../repositories/discount-repository.js";

export type DiscountPricingItem = Readonly<{ category: ProductCategory; collectionIds: readonly string[]; lineTotalPaise: number; productId: string }>;
export type AppliedDiscount = Readonly<{ code: string; discountId: string; discountPaise: number }>;
export interface DiscountServicePort {
  claim(brandId: string, checkoutIdempotencyKey: string, code: string, subtotalPaise: number, items: readonly DiscountPricingItem[]): Promise<AppliedDiscount>;
  commit(brandId: string, checkoutIdempotencyKey: string): Promise<void>;
  release(brandId: string, checkoutIdempotencyKey: string): Promise<void>;
}
export class DiscountService implements DiscountServicePort {
  public constructor(private readonly repository: DiscountRepositoryPort = new DiscountRepository(), private readonly now: () => Date = () => new Date()) {}
  public async claim(brandId: string, checkoutIdempotencyKey: string, code: string, subtotalPaise: number, items: readonly DiscountPricingItem[]) {
    const existing = await this.repository.findClaim(brandId, checkoutIdempotencyKey);
    if (existing !== null) {
      if (existing.code !== code || existing.status === "released") throw this.conflict("Checkout discount claim does not match this request.");
      return { code: existing.code, discountId: existing.discountId.toString(), discountPaise: existing.discountPaise };
    }
    const coupon = await this.repository.findByCode(brandId, code); const now = this.now();
    if (coupon === null || !coupon.active) throw this.conflict("Discount code is invalid or inactive.");
    if (coupon.startsAt !== null && coupon.startsAt !== undefined && coupon.startsAt > now) throw this.conflict("Discount code is not active yet.");
    if (coupon.expiresAt !== null && coupon.expiresAt !== undefined && coupon.expiresAt <= now) throw this.conflict("Discount code has expired.");
    if (subtotalPaise < coupon.minimumOrderPaise) throw this.conflict(`Discount requires a minimum order of ${coupon.minimumOrderPaise} paise.`);
    const eligibleSubtotal = items.filter((item) => this.eligible(coupon, item)).reduce((sum, item) => sum + item.lineTotalPaise, 0);
    if (eligibleSubtotal === 0) throw this.conflict("Discount does not apply to the items in this cart.");
    let discountPaise = coupon.discountType === "fixed" ? coupon.fixedAmountPaise ?? 0 : Math.floor(eligibleSubtotal * (coupon.percentageBps ?? 0) / 10_000);
    if (coupon.maximumDiscountPaise !== null && coupon.maximumDiscountPaise !== undefined) discountPaise = Math.min(discountPaise, coupon.maximumDiscountPaise);
    discountPaise = Math.min(discountPaise, eligibleSubtotal, subtotalPaise);
    if (discountPaise <= 0 || !Number.isSafeInteger(discountPaise)) throw this.conflict("Discount code does not produce a valid discount.");
    try { await this.repository.claim({ brandId, checkoutIdempotencyKey, code, discountId: coupon._id.toString(), discountPaise, now }); }
    catch (error: unknown) { if (error instanceof Error && error.message === "COUPON_CLAIM_UNAVAILABLE") throw this.conflict("Discount usage limit has been reached."); throw error; }
    return { code, discountId: coupon._id.toString(), discountPaise };
  }
  public async commit(brandId: string, key: string) { await this.repository.commitClaim(brandId, key, this.now()); }
  public async release(brandId: string, key: string) { await this.repository.releaseClaim(brandId, key, this.now()); }
  private eligible(coupon: DiscountRecord, item: DiscountPricingItem) {
    const unrestricted = coupon.restrictions.categories.length === 0 && coupon.restrictions.collectionIds.length === 0 && coupon.restrictions.productIds.length === 0;
    return unrestricted || coupon.restrictions.categories.includes(item.category) || coupon.restrictions.productIds.some((id) => id.toString() === item.productId) || coupon.restrictions.collectionIds.some((id) => item.collectionIds.includes(id.toString()));
  }
  private conflict(message: string) { return new AppError({ code: ERROR_CODES.CONFLICT, message, statusCode: 409 }); }
}
