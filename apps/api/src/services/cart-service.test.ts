import { describe, expect, it, vi } from "vitest";

import { BrandModel } from "../models/index.js";
import type { BrandConfigRepositoryPort } from "../repositories/brand-config-repository.js";
import type {
  CartRecord,
  CartRepositoryPort,
  CurrentCartVariantRecord,
} from "../repositories/cart-repository.js";
import { CartService } from "./cart-service.js";

const productId = "65a000000000000000000002";
const variantId = "65a000000000000000000003";
const inventoryItemId = "65a000000000000000000004";
const generatedCartId = "A".repeat(43);
const existingCartId = "B".repeat(43);
const fixedNow = new Date("2026-08-08T00:00:00.000Z");

const currentVariant: CurrentCartVariantRecord = {
  availableQuantity: 5,
  category: "rings",
  collectionIds: [],
  colour: "Warm Gold",
  compareAtPricePaise: 4_500_000,
  finish: "High Polish",
  image: {
    alt: "Moonstone ring",
    url: "https://images.example.test/ring.jpg",
  },
  inventoryItemId,
  material: "18K Gold Vermeil",
  name: "Moonstone Ring",
  pricePaise: 3_850_000,
  productId,
  size: "14",
  slug: "moonstone-ring",
  sku: "MOON-RING-14",
  title: "Size 14",
  variantId,
};

function createBrandRepository(): BrandConfigRepositoryPort {
  return {
    findActiveBrand: async () =>
      new BrandModel({
        brandKey: "replaceable-brand",
        contact: { email: "care@example.test", phone: "+919000000001" },
        features: {
          analyticsEnabled: true,
          discountCodesEnabled: true,
          orderTrackingEnabled: true,
          searchEnabled: true,
        },
        name: "Replaceable Brand",
        theme: {
          accentColour: "#B8894A",
          backgroundColour: "#FAF7F2",
          bodyFontFamily: "Inter",
          headingFontFamily: "Georgia",
          primaryColour: "#241B18",
          secondaryColour: "#E9DED2",
          textColour: "#332925",
        },
      }),
  };
}

function createCartRepository(options: Readonly<{
  cart?: CartRecord;
  variant?: CurrentCartVariantRecord;
}> = {}) {
  let cart: CartRecord | null = options.cart ?? null;
  const variant = options.variant ?? currentVariant;
  const repository: CartRepositoryPort = {
    createActiveCart: vi.fn(async ({ cartId }) => {
      cart = { cartId, items: [] };
      return cart;
    }),
    findActiveCart: vi.fn(async ({ cartId }) =>
      cart !== null && cart.cartId === cartId ? cart : null,
    ),
    findCurrentVariants: vi.fn(async (_brandId, variantIds) =>
      variantIds.includes(variant.variantId)
        ? new Map([[variant.variantId, variant]])
        : new Map(),
    ),
    markConverted: vi.fn(async () => undefined),
    removeItem: vi.fn(async ({ cartId, variantId: removedVariantId }) => {
      if (cart === null || cart.cartId !== cartId) return null;
      const currentCart = cart;
      cart = {
        cartId: currentCart.cartId,
        items: currentCart.items.filter(
          (item) => item.variantId !== removedVariantId,
        ),
      };
      return cart;
    }),
    setItem: vi.fn(
      async ({ cartId, productId: savedProductId, quantity, variantId: savedVariantId }) => {
        if (cart === null || cart.cartId !== cartId) return null;
        const currentCart = cart;
        cart = {
          cartId: currentCart.cartId,
          items: [
            ...currentCart.items.filter(
              (item) => item.variantId !== savedVariantId,
            ),
            {
              productId: savedProductId,
              quantity,
              variantId: savedVariantId,
            },
          ],
        };
        return cart;
      },
    ),
    touch: vi.fn(async () => undefined),
  };

  return repository;
}

function createService(repository: CartRepositoryPort) {
  return new CartService(repository, createBrandRepository(), {
    generateCartId: () => generatedCartId,
    now: () => fixedNow,
    orderingPolicy: { requireOrderingEnabled: async () => undefined },
  });
}

describe("CartService", () => {
  it("replaces unknown supplied identifiers instead of accepting session fixation", async () => {
    const repository = createCartRepository();
    const session = await createService(repository).getCart(existingCartId);

    expect(session.cartId).toBe(generatedCartId);
    expect(session.cart).toEqual({
      currency: "INR",
      hasInvalidItems: false,
      itemCount: 0,
      items: [],
      subtotalPaise: 0,
    });
    expect(repository.createActiveCart).toHaveBeenCalledWith(
      expect.objectContaining({ cartId: generatedCartId }),
    );
  });

  it("adds and merges variants using only current server product data", async () => {
    const repository = createCartRepository({
      cart: {
        cartId: existingCartId,
        items: [{ productId, quantity: 1, variantId }],
      },
    });
    const session = await createService(repository).addItem(existingCartId, {
      quantity: 1,
      variantId,
    });

    expect(repository.setItem).toHaveBeenCalledWith(
      expect.objectContaining({
        productId,
        quantity: 2,
        variantId,
      }),
    );
    expect(session.cart).toMatchObject({
      itemCount: 2,
      subtotalPaise: 7_700_000,
    });
    expect(session.cart.items[0]).toMatchObject({
      name: "Moonstone Ring",
      status: "available",
      unitPricePaise: 3_850_000,
    });
  });

  it("rejects quantities above current available stock without writing a cart item", async () => {
    const repository = createCartRepository({
      cart: { cartId: existingCartId, items: [] },
      variant: { ...currentVariant, availableQuantity: 1 },
    });

    await expect(
      createService(repository).addItem(existingCartId, {
        quantity: 2,
        variantId,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT", statusCode: 409 });
    expect(repository.setItem).not.toHaveBeenCalled();
  });

  it("does not create an orphan cart for an unavailable add selection", async () => {
    const repository = createCartRepository();
    vi.mocked(repository.findCurrentVariants).mockResolvedValue(new Map());

    await expect(
      createService(repository).addItem(undefined, { quantity: 1, variantId }),
    ).rejects.toMatchObject({ code: "CONFLICT", statusCode: 409 });
    expect(repository.createActiveCart).not.toHaveBeenCalled();
  });

  it("keeps items that later become invalid and excludes them from subtotal", async () => {
    const repository = createCartRepository({
      cart: {
        cartId: existingCartId,
        items: [{ productId, quantity: 2, variantId }],
      },
      variant: { ...currentVariant, availableQuantity: 1 },
    });
    const session = await createService(repository).getCart(existingCartId);

    expect(session.cart).toMatchObject({
      hasInvalidItems: true,
      itemCount: 2,
      subtotalPaise: 0,
    });
    expect(session.cart.items[0]).toMatchObject({
      message: "The selected quantity is currently unavailable.",
      status: "out_of_stock",
    });
  });

  it("updates exact quantity and removes a line without inventory operations", async () => {
    const repository = createCartRepository({
      cart: {
        cartId: existingCartId,
        items: [{ productId, quantity: 1, variantId }],
      },
    });
    const service = createService(repository);
    const updated = await service.updateItem(existingCartId, variantId, {
      quantity: 3,
    });
    const removed = await service.removeItem(existingCartId, variantId);

    expect(updated.cart.itemCount).toBe(3);
    expect(removed.cart.items).toEqual([]);
    expect(repository.removeItem).toHaveBeenCalledOnce();
  });
});
