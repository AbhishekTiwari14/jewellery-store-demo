import type {
  AdminDiscountInput,
  AdminDiscountListQuery,
} from "@jewellery/contracts";
import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import type {
  CouponClaimRecord,
  DiscountRecord,
  DiscountRepositoryPort,
} from "../repositories/discount-repository.js";
import { DiscountService } from "./discount-service.js";

const NOW = new Date("2026-08-10T10:00:00.000Z");
const BRAND_ID = new Types.ObjectId().toString();
const PRODUCT_ID = new Types.ObjectId();
const COLLECTION_ID = new Types.ObjectId();

function discount(overrides: Partial<DiscountRecord> = {}): DiscountRecord {
  return {
    _id: new Types.ObjectId(),
    active: true,
    claimedCount: 0,
    code: "SAVE20",
    createdAt: new Date("2026-08-01T00:00:00.000Z"),
    description: "Twenty percent off selected jewellery.",
    discountType: "percentage",
    minimumOrderPaise: 0,
    name: "Save twenty",
    percentageBps: 2_000,
    redeemedCount: 0,
    restrictions: { categories: [], collectionIds: [], productIds: [] },
    updatedAt: new Date("2026-08-01T00:00:00.000Z"),
    ...overrides,
  };
}

class FakeDiscountRepository implements DiscountRepositoryPort {
  public claimRecord: CouponClaimRecord | null = null;

  public constructor(public coupon: DiscountRecord | null) {}

  public async archive(): Promise<boolean> { return false; }
  public async commitClaim(): Promise<boolean> { return false; }
  public async create(_brandId: string, _input: AdminDiscountInput): Promise<DiscountRecord> { throw new Error("Not used by pricing tests."); }
  public async findByCode(): Promise<DiscountRecord | null> { return this.coupon; }
  public async findById(): Promise<DiscountRecord | null> { return null; }
  public async findClaim(): Promise<CouponClaimRecord | null> { return this.claimRecord; }
  public async list(_brandId: string, _query: AdminDiscountListQuery): Promise<Readonly<{ items: readonly DiscountRecord[]; totalItems: number }>> { return { items: [], totalItems: 0 }; }
  public async releaseClaim(): Promise<boolean> { return false; }
  public async update(_brandId: string, _discountId: string, _input: AdminDiscountInput): Promise<DiscountRecord | null> { return null; }

  public async claim(input: Readonly<{
    brandId: string;
    checkoutIdempotencyKey: string;
    code: string;
    discountId: string;
    discountPaise: number;
    now: Date;
  }>): Promise<Readonly<{ changed: boolean; claim: CouponClaimRecord }>> {
    if (
      this.coupon?.usageLimit !== null &&
      this.coupon?.usageLimit !== undefined &&
      this.coupon.claimedCount >= this.coupon.usageLimit
    ) {
      throw new Error("COUPON_CLAIM_UNAVAILABLE");
    }
    const claim: CouponClaimRecord = {
      code: input.code,
      discountId: new Types.ObjectId(input.discountId),
      discountPaise: input.discountPaise,
      status: "active",
    };
    this.claimRecord = claim;
    return { changed: true, claim };
  }
}

const item = {
  category: "rings" as const,
  collectionIds: [COLLECTION_ID.toString()],
  lineTotalPaise: 200_000,
  productId: PRODUCT_ID.toString(),
};

describe("DiscountService", () => {
  it("rejects expired coupons", async () => {
    const service = new DiscountService(
      new FakeDiscountRepository(
        discount({ expiresAt: new Date("2026-08-10T09:59:59.000Z") }),
      ),
      () => NOW,
    );

    await expect(
      service.claim(BRAND_ID, "checkout-expired", "SAVE20", 200_000, [item]),
    ).rejects.toMatchObject({ statusCode: 409, message: "Discount code has expired." });
  });

  it("enforces minimum order value", async () => {
    const service = new DiscountService(
      new FakeDiscountRepository(discount({ minimumOrderPaise: 250_000 })),
      () => NOW,
    );

    await expect(
      service.claim(BRAND_ID, "checkout-minimum", "SAVE20", 200_000, [item]),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("rejects coupons when no cart item matches their restrictions", async () => {
    const service = new DiscountService(
      new FakeDiscountRepository(
        discount({
          restrictions: {
            categories: ["earrings"],
            collectionIds: [],
            productIds: [],
          },
        }),
      ),
      () => NOW,
    );

    await expect(
      service.claim(BRAND_ID, "checkout-restricted", "SAVE20", 200_000, [item]),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: "Discount does not apply to the items in this cart.",
    });
  });

  it("applies rules only to eligible lines and caps percentage discounts", async () => {
    const repository = new FakeDiscountRepository(
      discount({
        maximumDiscountPaise: 25_000,
        percentageBps: 5_000,
        restrictions: {
          categories: [],
          collectionIds: [],
          productIds: [PRODUCT_ID],
        },
      }),
    );
    const service = new DiscountService(repository, () => NOW);

    const result = await service.claim(
      BRAND_ID,
      "checkout-capped",
      "SAVE20",
      300_000,
      [
        item,
        {
          category: "earrings",
          collectionIds: [],
          lineTotalPaise: 100_000,
          productId: new Types.ObjectId().toString(),
        },
      ],
    );

    expect(result.discountPaise).toBe(25_000);
    expect(repository.claimRecord?.discountPaise).toBe(25_000);
  });

  it("rejects a claim after the usage limit is reached", async () => {
    const service = new DiscountService(
      new FakeDiscountRepository(
        discount({ claimedCount: 10, usageLimit: 10 }),
      ),
      () => NOW,
    );

    await expect(
      service.claim(BRAND_ID, "checkout-limited", "SAVE20", 200_000, [item]),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: "Discount usage limit has been reached.",
    });
  });
});
