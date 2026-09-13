import { randomBytes } from "node:crypto";

import {
  ERROR_CODES,
  publicCartItemSchema,
  publicCartSchema,
  type AddCartItemBody,
  type PublicCart,
  type PublicCartItem,
  type UpdateCartItemBody,
} from "@jewellery/contracts";

import { AppError } from "../errors/app-error.js";
import {
  BrandConfigRepository,
  type BrandConfigRepositoryPort,
} from "../repositories/brand-config-repository.js";
import {
  CartRepository,
  type CartRecord,
  type CartRepositoryPort,
  type CurrentCartVariantRecord,
} from "../repositories/cart-repository.js";
import { StorefrontOrderingPolicy, type StorefrontOrderingPolicyPort } from "./storefront-ordering-policy.js";

const CART_LIFETIME_MS = 30 * 24 * 60 * 60 * 1_000;
const CART_ID_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;

export type CartSession = Readonly<{
  cart: PublicCart;
  cartId: string;
  expiresAt: Date;
}>;

export interface CartServicePort {
  addItem(
    cartId: string | undefined,
    input: AddCartItemBody,
  ): Promise<CartSession>;
  getCart(cartId: string | undefined): Promise<CartSession>;
  removeItem(
    cartId: string | undefined,
    variantId: string,
  ): Promise<CartSession>;
  updateItem(
    cartId: string | undefined,
    variantId: string,
    input: UpdateCartItemBody,
  ): Promise<CartSession>;
}

type ResolvedCart = Readonly<{
  brandId: string;
  cart: CartRecord;
  expiresAt: Date;
}>;

export class CartService implements CartServicePort {
  private readonly brandRepository: BrandConfigRepositoryPort;
  private readonly cartRepository: CartRepositoryPort;
  private readonly generateCartId: () => string;
  private readonly now: () => Date;
  private readonly orderingPolicy: StorefrontOrderingPolicyPort;

  public constructor(
    cartRepository: CartRepositoryPort = new CartRepository(),
    brandRepository: BrandConfigRepositoryPort = new BrandConfigRepository(),
    options: Readonly<{
      generateCartId?: () => string;
      now?: () => Date;
      orderingPolicy?: StorefrontOrderingPolicyPort;
    }> = {},
  ) {
    this.cartRepository = cartRepository;
    this.brandRepository = brandRepository;
    this.generateCartId =
      options.generateCartId ?? (() => randomBytes(32).toString("base64url"));
    this.now = options.now ?? (() => new Date());
    this.orderingPolicy = options.orderingPolicy ?? new StorefrontOrderingPolicy();
  }

  public async getCart(cartId: string | undefined): Promise<CartSession> {
    const resolved = await this.resolveCart(cartId);
    return this.createSession(resolved);
  }

  public async addItem(
    cartId: string | undefined,
    input: AddCartItemBody,
  ): Promise<CartSession> {
    const brandId = await this.getActiveBrandId();
    await this.orderingPolicy.requireOrderingEnabled(brandId);
    const currentVariant = await this.getPurchasableVariant(
      brandId,
      input.variantId,
    );
    const resolved = await this.resolveCart(cartId, brandId);
    const existingQuantity =
      resolved.cart.items.find((item) => item.variantId === input.variantId)
        ?.quantity ?? 0;
    const desiredQuantity = existingQuantity + input.quantity;

    if (desiredQuantity > 99) {
      throw new AppError({
        code: ERROR_CODES.BAD_REQUEST,
        message: "Cart item quantity cannot exceed 99.",
        statusCode: 400,
      });
    }

    this.requireAvailableQuantity(currentVariant, desiredQuantity);
    const cart = await this.cartRepository.setItem({
      brandId: resolved.brandId,
      cartId: resolved.cart.cartId,
      expiresAt: resolved.expiresAt,
      productId: currentVariant.productId,
      quantity: desiredQuantity,
      variantId: input.variantId,
    });

    if (cart === null) {
      throw this.cartUnavailableError();
    }

    return this.createSession({ ...resolved, cart });
  }

  public async updateItem(
    cartId: string | undefined,
    variantId: string,
    input: UpdateCartItemBody,
  ): Promise<CartSession> {
    const resolved = await this.resolveCart(cartId);
    await this.orderingPolicy.requireOrderingEnabled(resolved.brandId);
    const existingItem = resolved.cart.items.find(
      (item) => item.variantId === variantId,
    );

    if (existingItem === undefined) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        message: "Cart item was not found.",
        statusCode: 404,
      });
    }

    const currentVariant = await this.getPurchasableVariant(
      resolved.brandId,
      variantId,
    );
    this.requireAvailableQuantity(currentVariant, input.quantity);
    const cart = await this.cartRepository.setItem({
      brandId: resolved.brandId,
      cartId: resolved.cart.cartId,
      expiresAt: resolved.expiresAt,
      productId: currentVariant.productId,
      quantity: input.quantity,
      variantId,
    });

    if (cart === null) {
      throw this.cartUnavailableError();
    }

    return this.createSession({ ...resolved, cart });
  }

  public async removeItem(
    cartId: string | undefined,
    variantId: string,
  ): Promise<CartSession> {
    const resolved = await this.resolveCart(cartId);
    const cart = await this.cartRepository.removeItem({
      brandId: resolved.brandId,
      cartId: resolved.cart.cartId,
      expiresAt: resolved.expiresAt,
      variantId,
    });

    if (cart === null) {
      throw this.cartUnavailableError();
    }

    return this.createSession({ ...resolved, cart });
  }

  private async resolveCart(
    suppliedCartId: string | undefined,
    resolvedBrandId?: string,
  ): Promise<ResolvedCart> {
    const brandId = resolvedBrandId ?? (await this.getActiveBrandId());

    const now = this.now();
    const expiresAt = new Date(now.getTime() + CART_LIFETIME_MS);
    const cart =
      suppliedCartId !== undefined && CART_ID_PATTERN.test(suppliedCartId)
        ? await this.cartRepository.findActiveCart({
            brandId,
            cartId: suppliedCartId,
            now,
          })
        : null;

    if (cart !== null) {
      await this.cartRepository.touch({
        brandId,
        cartId: cart.cartId,
        expiresAt,
      });
      return { brandId, cart, expiresAt };
    }

    const cartId = this.generateCartId();

    if (!CART_ID_PATTERN.test(cartId)) {
      throw new Error("Generated cart identifier is not valid.");
    }

    return {
      brandId,
      cart: await this.cartRepository.createActiveCart({
        brandId,
        cartId,
        expiresAt,
      }),
      expiresAt,
    };
  }

  private async getActiveBrandId(): Promise<string> {
    const brand = await this.brandRepository.findActiveBrand();

    if (brand === null) {
      throw new AppError({
        code: ERROR_CODES.SERVICE_UNAVAILABLE,
        message: "Storefront configuration is not available.",
        statusCode: 503,
      });
    }

    return brand._id.toString();
  }

  private async createSession(resolved: ResolvedCart): Promise<CartSession> {
    const variants = await this.cartRepository.findCurrentVariants(
      resolved.brandId,
      resolved.cart.items.map((item) => item.variantId),
    );
    const items = resolved.cart.items.map((item) =>
      this.toPublicItem(item, variants.get(item.variantId)),
    );
    const subtotalPaise = items.reduce(
      (subtotal, item) => subtotal + (item.lineTotalPaise ?? 0),
      0,
    );

    if (!Number.isSafeInteger(subtotalPaise)) {
      throw new Error("Cart subtotal exceeded the safe integer range.");
    }

    return {
      cart: publicCartSchema.parse({
        currency: "INR",
        hasInvalidItems: items.some((item) => item.status !== "available"),
        itemCount: items.reduce((count, item) => count + item.quantity, 0),
        items,
        subtotalPaise,
      }),
      cartId: resolved.cart.cartId,
      expiresAt: resolved.expiresAt,
    };
  }

  private toPublicItem(
    item: CartRecord["items"][number],
    variant: CurrentCartVariantRecord | undefined,
  ): PublicCartItem {
    if (variant === undefined || variant.productId !== item.productId) {
      return publicCartItemSchema.parse({
        message: "This piece is no longer available and can be removed.",
        name: "Unavailable jewellery item",
        productId: item.productId,
        quantity: item.quantity,
        status: "unavailable",
        variant: { title: "Unavailable variant" },
        variantId: item.variantId,
      });
    }

    const baseItem = {
      name: variant.name,
      productId: variant.productId,
      quantity: item.quantity,
      slug: variant.slug,
      unitPricePaise: variant.pricePaise,
      variant: {
        colour: variant.colour,
        finish: variant.finish,
        material: variant.material,
        title: variant.title,
        ...(variant.size === undefined ? {} : { size: variant.size }),
      },
      variantId: variant.variantId,
      ...(variant.compareAtPricePaise === undefined
        ? {}
        : { compareAtPricePaise: variant.compareAtPricePaise }),
      ...(variant.image === undefined ? {} : { image: variant.image }),
    };

    if (variant.availableQuantity < item.quantity) {
      return publicCartItemSchema.parse({
        ...baseItem,
        message: "The selected quantity is currently unavailable.",
        status: "out_of_stock",
      });
    }

    const lineTotalPaise = variant.pricePaise * item.quantity;

    if (!Number.isSafeInteger(lineTotalPaise)) {
      throw new Error("Cart line total exceeded the safe integer range.");
    }

    return publicCartItemSchema.parse({
      ...baseItem,
      lineTotalPaise,
      status: "available",
    });
  }

  private async getPurchasableVariant(
    brandId: string,
    variantId: string,
  ): Promise<CurrentCartVariantRecord> {
    const variants = await this.cartRepository.findCurrentVariants(brandId, [
      variantId,
    ]);
    const variant = variants.get(variantId);

    if (variant === undefined) {
      throw new AppError({
        code: ERROR_CODES.CONFLICT,
        message: "The selected variant is no longer available.",
        statusCode: 409,
      });
    }

    return variant;
  }

  private requireAvailableQuantity(
    variant: CurrentCartVariantRecord,
    quantity: number,
  ): void {
    if (variant.availableQuantity < quantity) {
      throw new AppError({
        code: ERROR_CODES.CONFLICT,
        message: "The selected quantity is not currently available.",
        statusCode: 409,
      });
    }
  }

  private cartUnavailableError(): AppError {
    return new AppError({
      code: ERROR_CODES.CONFLICT,
      message: "The cart is no longer active. Please try again.",
      statusCode: 409,
    });
  }
}
