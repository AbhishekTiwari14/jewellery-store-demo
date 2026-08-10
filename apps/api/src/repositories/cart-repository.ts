import mongoose, { Types } from "mongoose";

import {
  CartModel,
  calculateAvailableStock,
  InventoryItemModel,
  ProductModel,
} from "../models/index.js";

export type CartLineRecord = Readonly<{
  productId: string;
  quantity: number;
  variantId: string;
}>;

export type CartRecord = Readonly<{
  cartId: string;
  items: readonly CartLineRecord[];
}>;

export type CurrentCartVariantRecord = Readonly<{
  availableQuantity: number;
  category: "bracelets" | "earrings" | "necklaces" | "rings";
  collectionIds: readonly string[];
  colour: string;
  compareAtPricePaise?: number;
  finish: string;
  image?: Readonly<{ alt: string; url: string }>;
  inventoryItemId: string;
  material: string;
  name: string;
  pricePaise: number;
  productId: string;
  size?: string;
  slug: string;
  sku: string;
  title: string;
  variantId: string;
}>;

export interface CartRepositoryPort {
  createActiveCart(input: Readonly<{
    brandId: string;
    cartId: string;
    expiresAt: Date;
  }>): Promise<CartRecord>;
  findActiveCart(input: Readonly<{
    brandId: string;
    cartId: string;
    now: Date;
  }>): Promise<CartRecord | null>;
  findCurrentVariants(
    brandId: string,
    variantIds: readonly string[],
  ): Promise<ReadonlyMap<string, CurrentCartVariantRecord>>;
  markConverted(input: Readonly<{
    brandId: string;
    cartId: string;
  }>): Promise<void>;
  removeItem(input: Readonly<{
    brandId: string;
    cartId: string;
    expiresAt: Date;
    variantId: string;
  }>): Promise<CartRecord | null>;
  setItem(input: Readonly<{
    brandId: string;
    cartId: string;
    expiresAt: Date;
    productId: string;
    quantity: number;
    variantId: string;
  }>): Promise<CartRecord | null>;
  touch(input: Readonly<{
    brandId: string;
    cartId: string;
    expiresAt: Date;
  }>): Promise<void>;
}

type CartLeanRecord = Readonly<{
  cartId: string;
  items: Array<{
    productId: Types.ObjectId;
    quantity: number;
    variantId: Types.ObjectId;
  }>;
}>;

type ProductCartProjection = Readonly<{
  _id: Types.ObjectId;
  category: "bracelets" | "earrings" | "necklaces" | "rings";
  collectionIds: Types.ObjectId[];
  media: Array<{ alt: string; sortOrder: number; url: string }>;
  name: string;
  slug: string;
  variants: Array<{
    _id: Types.ObjectId;
    colour: string;
    compareAtPricePaise?: number | null;
    finish: string;
    inventoryItemId: Types.ObjectId;
    isActive: boolean;
    material: string;
    pricePaise: number;
    size?: string | null;
    sku: string;
    title: string;
  }>;
}>;

function mapCart(cart: CartLeanRecord): CartRecord {
  return {
    cartId: cart.cartId,
    items: cart.items.map((item) => ({
      productId: item.productId.toString(),
      quantity: item.quantity,
      variantId: item.variantId.toString(),
    })),
  };
}

export class CartRepository implements CartRepositoryPort {
  public async findActiveCart(
    input: Readonly<{ brandId: string; cartId: string; now: Date }>,
  ): Promise<CartRecord | null> {
    const cart = await CartModel.findOne({
      brandId: new Types.ObjectId(input.brandId),
      cartId: input.cartId,
      expiresAt: mongoose.trusted({ $gt: input.now }),
      status: "active",
    })
      .select({ cartId: 1, items: 1 })
      .lean<CartLeanRecord>()
      .exec();

    return cart === null ? null : mapCart(cart);
  }

  public async createActiveCart(
    input: Readonly<{ brandId: string; cartId: string; expiresAt: Date }>,
  ): Promise<CartRecord> {
    const cart = await CartModel.create({
      brandId: new Types.ObjectId(input.brandId),
      cartId: input.cartId,
      expiresAt: input.expiresAt,
      items: [],
    });

    return mapCart(cart.toObject<CartLeanRecord>());
  }

  public async touch(
    input: Readonly<{ brandId: string; cartId: string; expiresAt: Date }>,
  ): Promise<void> {
    await CartModel.updateOne(
      {
        brandId: new Types.ObjectId(input.brandId),
        cartId: input.cartId,
        status: "active",
      },
      { $set: { expiresAt: input.expiresAt } },
    ).exec();
  }

  public async markConverted(
    input: Readonly<{ brandId: string; cartId: string }>,
  ): Promise<void> {
    await CartModel.updateOne(
      {
        brandId: new Types.ObjectId(input.brandId),
        cartId: input.cartId,
        status: "active",
      },
      { $set: { status: "converted" } },
    ).exec();
  }

  public async setItem(
    input: Readonly<{
      brandId: string;
      cartId: string;
      expiresAt: Date;
      productId: string;
      quantity: number;
      variantId: string;
    }>,
  ): Promise<CartRecord | null> {
    const cart = await CartModel.findOne({
      brandId: new Types.ObjectId(input.brandId),
      cartId: input.cartId,
      status: "active",
    }).exec();

    if (cart === null) {
      return null;
    }

    const variantId = new Types.ObjectId(input.variantId);
    const existingItem = cart.items.find((item) =>
      item.variantId.equals(variantId),
    );

    if (existingItem === undefined) {
      cart.items.push({
        productId: new Types.ObjectId(input.productId),
        quantity: input.quantity,
        variantId,
      });
    } else {
      existingItem.productId = new Types.ObjectId(input.productId);
      existingItem.quantity = input.quantity;
    }

    cart.expiresAt = input.expiresAt;
    await cart.save();
    return mapCart(cart.toObject<CartLeanRecord>());
  }

  public async removeItem(
    input: Readonly<{
      brandId: string;
      cartId: string;
      expiresAt: Date;
      variantId: string;
    }>,
  ): Promise<CartRecord | null> {
    const cart = await CartModel.findOne({
      brandId: new Types.ObjectId(input.brandId),
      cartId: input.cartId,
      status: "active",
    }).exec();

    if (cart === null) {
      return null;
    }

    cart.set(
      "items",
      cart.items.filter(
        (item) => item.variantId.toString() !== input.variantId,
      ),
    );
    cart.expiresAt = input.expiresAt;
    await cart.save();
    return mapCart(cart.toObject<CartLeanRecord>());
  }

  public async findCurrentVariants(
    brandId: string,
    variantIds: readonly string[],
  ): Promise<ReadonlyMap<string, CurrentCartVariantRecord>> {
    if (variantIds.length === 0) {
      return new Map();
    }

    const objectVariantIds = variantIds.map((id) => new Types.ObjectId(id));
    const now = new Date();
    const products = await ProductModel.find({
      brandId: new Types.ObjectId(brandId),
      deletedAt: null,
      publishedAt: mongoose.trusted({ $lte: now, $ne: null }),
      status: "published",
      "variants._id": mongoose.trusted({ $in: objectVariantIds }),
    })
      .select({ category: 1, collectionIds: 1, media: 1, name: 1, slug: 1, variants: 1 })
      .lean<ProductCartProjection[]>()
      .exec();
    const matchingVariants = products.flatMap((product) =>
      product.variants
        .filter(
          (variant) =>
            variant.isActive &&
            variantIds.includes(variant._id.toString()),
        )
        .map((variant) => ({ product, variant })),
    );
    const inventory = await InventoryItemModel.find({
      _id: mongoose.trusted({
        $in: matchingVariants.map(({ variant }) => variant.inventoryItemId),
      }),
      brandId: new Types.ObjectId(brandId),
      deletedAt: null,
    })
      .select({ onHand: 1, reserved: 1 })
      .lean()
      .exec();
    const availability = new Map(
      inventory.map((item) => [
        item._id.toString(),
        calculateAvailableStock(item),
      ]),
    );

    return new Map(
      matchingVariants.map(({ product, variant }) => {
        const image = [...product.media].sort(
          (left, right) => left.sortOrder - right.sortOrder,
        )[0];
        const record: CurrentCartVariantRecord = {
          availableQuantity:
            availability.get(variant.inventoryItemId.toString()) ?? 0,
          category: product.category,
          collectionIds: product.collectionIds.map(String),
          colour: variant.colour,
          finish: variant.finish,
          inventoryItemId: variant.inventoryItemId.toString(),
          material: variant.material,
          name: product.name,
          pricePaise: variant.pricePaise,
          productId: product._id.toString(),
          slug: product.slug,
          sku: variant.sku,
          title: variant.title,
          variantId: variant._id.toString(),
          ...(variant.compareAtPricePaise === null ||
          variant.compareAtPricePaise === undefined
            ? {}
            : { compareAtPricePaise: variant.compareAtPricePaise }),
          ...(image === undefined
            ? {}
            : { image: { alt: image.alt, url: image.url } }),
          ...(variant.size === null || variant.size === undefined
            ? {}
            : { size: variant.size }),
        };

        return [record.variantId, record] as const;
      }),
    );
  }
}
