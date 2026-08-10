import { createHash, randomBytes } from "node:crypto";

import {
  anonymousCartIdSchema,
  ERROR_CODES,
  guestCheckoutBodySchema,
  guestCheckoutResultSchema,
  type GuestCheckoutBody,
  type GuestCheckoutResult,
} from "@jewellery/contracts";
import { Types } from "mongoose";

import { AppError } from "../errors/app-error.js";
import {
  BrandConfigRepository,
  type BrandConfigRepositoryPort,
} from "../repositories/brand-config-repository.js";
import {
  CartRepository,
  type CartRepositoryPort,
  type CurrentCartVariantRecord,
} from "../repositories/cart-repository.js";
import {
  OrderRepository,
  type CheckoutOrderRecord,
  type OrderRepositoryPort,
  type OrderSnapshotItem,
} from "../repositories/order-repository.js";
import { InventoryService, type InventoryServicePort } from "./inventory-service.js";
import {
  DemoPaymentProvider,
  type PaymentProvider,
  type PaymentResult,
} from "./payment-provider.js";
import type {
  CheckoutCommunicationResult,
  OrderExperienceServicePort,
} from "./order-experience-service.js";
import { DiscountService, type DiscountServicePort } from "./discount-service.js";
import type { AnalyticsServicePort } from "./analytics-service.js";

const RESERVATION_LIFETIME_MS = 15 * 60 * 1_000;
const MAX_ORDER_NUMBER_ATTEMPTS = 5;

type CheckoutServiceDependencies = Readonly<{
  analyticsService?: Pick<AnalyticsServicePort, "recordCheckoutOutcome">;
  brandRepository?: BrandConfigRepositoryPort;
  cartRepository?: CartRepositoryPort;
  discountService?: DiscountServicePort;
  generateOrderSuffix?: () => string;
  inventoryService?: InventoryServicePort;
  now?: () => Date;
  orderRepository?: OrderRepositoryPort;
  orderExperienceService: Pick<OrderExperienceServicePort, "afterCheckout">;
  paymentProvider?: PaymentProvider;
}>;

export interface CheckoutServicePort {
  checkout(
    cartId: string | undefined,
    input: GuestCheckoutBody,
  ): Promise<GuestCheckoutResult>;
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11_000
  );
}

function reservationId(orderId: string, inventoryItemId: string): string {
  return `checkout_${orderId}_${inventoryItemId}`;
}

export class CheckoutService implements CheckoutServicePort {
  private readonly analyticsService:
    | Pick<AnalyticsServicePort, "recordCheckoutOutcome">
    | undefined;
  private readonly brandRepository: BrandConfigRepositoryPort;
  private readonly cartRepository: CartRepositoryPort;
  private readonly demoMode: boolean;
  private readonly discountService: DiscountServicePort;
  private readonly generateOrderSuffix: () => string;
  private readonly inventoryService: InventoryServicePort;
  private readonly now: () => Date;
  private readonly orderRepository: OrderRepositoryPort;
  private readonly orderExperienceService: Pick<
    OrderExperienceServicePort,
    "afterCheckout"
  >;
  private readonly paymentProvider: PaymentProvider;

  public constructor(
    demoMode: boolean,
    dependencies: CheckoutServiceDependencies,
  ) {
    this.analyticsService = dependencies.analyticsService;
    this.brandRepository =
      dependencies.brandRepository ?? new BrandConfigRepository();
    this.cartRepository = dependencies.cartRepository ?? new CartRepository();
    this.demoMode = demoMode;
    this.discountService = dependencies.discountService ?? new DiscountService();
    this.generateOrderSuffix =
      dependencies.generateOrderSuffix ??
      (() => randomBytes(5).toString("hex").toUpperCase());
    this.inventoryService =
      dependencies.inventoryService ?? new InventoryService();
    this.now = dependencies.now ?? (() => new Date());
    this.orderRepository =
      dependencies.orderRepository ?? new OrderRepository();
    this.orderExperienceService = dependencies.orderExperienceService;
    this.paymentProvider =
      dependencies.paymentProvider ?? new DemoPaymentProvider(demoMode);
  }

  public async checkout(
    suppliedCartId: string | undefined,
    input: GuestCheckoutBody,
  ): Promise<GuestCheckoutResult> {
    if (!this.demoMode) {
      throw new AppError({
        code: ERROR_CODES.SERVICE_UNAVAILABLE,
        message: "Checkout is unavailable because demo payments are disabled.",
        statusCode: 503,
      });
    }

    const cartIdResult = anonymousCartIdSchema.safeParse(suppliedCartId);

    if (!cartIdResult.success) {
      throw new AppError({
        code: ERROR_CODES.BAD_REQUEST,
        message: "A valid anonymous cart is required for checkout.",
        statusCode: 400,
      });
    }

    const parsed = guestCheckoutBodySchema.parse(input);

    const brand = await this.brandRepository.findActiveBrand();

    if (brand === null) {
      throw new AppError({
        code: ERROR_CODES.SERVICE_UNAVAILABLE,
        message: "Storefront configuration is not available.",
        statusCode: 503,
      });
    }

    if (parsed.discountCode !== undefined && !brand.features.discountCodesEnabled) {
      throw new AppError({
        code: ERROR_CODES.CONFLICT,
        message: "Discount codes are not enabled for this storefront.",
        statusCode: 409,
      });
    }

    const brandId = brand._id.toString();
    const fingerprint = this.createFingerprint(cartIdResult.data, parsed);
    const existing = await this.orderRepository.findCheckoutOrder(
      brandId,
      parsed.idempotencyKey,
    );

    if (existing !== null) {
      this.requireMatchingFingerprint(existing, fingerprint);

      if (existing.paymentStatus !== "pending" || existing.paymentReference !== undefined) {
        if (existing.paymentStatus === "paid") {
          await this.cartRepository.markConverted({
            brandId,
            cartId: cartIdResult.data,
          });
        }

        const communication =
          await this.orderExperienceService.afterCheckout(existing);
        return this.toResult(existing, communication);
      }
    }

    let order: CheckoutOrderRecord;
    try {
      order = existing ?? (await this.createPendingOrder({ brandId, cartId: cartIdResult.data, fingerprint, input: parsed }));
    } catch (error: unknown) {
      if (parsed.discountCode !== undefined) await this.discountService.release(brandId, parsed.idempotencyKey);
      throw error;
    }
    const acquiredReservationIds: string[] = [];

    try {
      for (const item of order.items) {
        const id = reservationId(order._id, item.inventoryItemId.toString());
        await this.inventoryService.reserve({
          brandId,
          expiresAt: order.reservationExpiresAt,
          inventoryItemId: item.inventoryItemId.toString(),
          quantity: item.quantity,
          referenceId: order._id,
          referenceType: "order",
          reservationId: id,
        });
        acquiredReservationIds.push(id);
      }
    } catch (error: unknown) {
      await this.releaseReservations(brandId, acquiredReservationIds);
      if (parsed.discountCode !== undefined) await this.discountService.release(brandId, parsed.idempotencyKey);
      await this.orderRepository.recordCheckoutPayment({
        brandId,
        checkoutIdempotencyKey: parsed.idempotencyKey,
        now: this.now(),
        payment: {
          paymentReference: `DEMO-${order._id}-inventory-unavailable`,
          paymentStatus: "failed",
        },
      });
      throw error;
    }

    let payment: PaymentResult;

    try {
      payment = await this.paymentProvider.process({
        amountPaise: order.totalPaise,
        currency: order.currency,
        demoOutcome: parsed.demoPaymentOutcome,
        orderId: order._id,
        orderNumber: order.orderNumber,
      });
    } catch (error: unknown) {
      await this.releaseReservations(brandId, acquiredReservationIds);
      if (parsed.discountCode !== undefined) await this.discountService.release(brandId, parsed.idempotencyKey);
      const failedOrder = await this.orderRepository.recordCheckoutPayment({
        brandId,
        checkoutIdempotencyKey: parsed.idempotencyKey,
        now: this.now(),
        payment: {
          paymentReference: `DEMO-${order._id}-provider-error`,
          paymentStatus: "failed",
        },
      });
      await this.orderExperienceService.afterCheckout(failedOrder);
      throw error;
    }

    const settled = await this.settleInventoryAndOrder({
      brandId,
      cartId: cartIdResult.data,
      order,
      payment,
    });
    await this.analyticsService?.recordCheckoutOutcome(settled);
    const communication =
      await this.orderExperienceService.afterCheckout(settled);

    return this.toResult(settled, communication);
  }

  private async createPendingOrder(input: Readonly<{
    brandId: string;
    cartId: string;
    fingerprint: string;
    input: GuestCheckoutBody;
  }>): Promise<CheckoutOrderRecord> {
    const now = this.now();
    const cart = await this.cartRepository.findActiveCart({
      brandId: input.brandId,
      cartId: input.cartId,
      now,
    });

    if (cart === null || cart.items.length === 0) {
      throw new AppError({
        code: ERROR_CODES.CONFLICT,
        message: "Your active cart is empty or no longer available.",
        statusCode: 409,
      });
    }

    const variants = await this.cartRepository.findCurrentVariants(
      input.brandId,
      cart.items.map((item) => item.variantId),
    );
    const items = cart.items.map((item) =>
      this.createSnapshotItem(item, variants.get(item.variantId)),
    );
    const subtotalPaise = items.reduce(
      (sum, item) => sum + item.lineTotalPaise,
      0,
    );

    if (!Number.isSafeInteger(subtotalPaise)) {
      throw new Error("Checkout subtotal exceeded the safe integer range.");
    }
    const discount = input.input.discountCode === undefined ? undefined : await this.discountService.claim(
      input.brandId, input.input.idempotencyKey, input.input.discountCode, subtotalPaise,
      cart.items.map((item) => {
        const variant = variants.get(item.variantId);
        if (variant === undefined) throw new AppError({ code: ERROR_CODES.CONFLICT, message: "A cart item is no longer available.", statusCode: 409 });
        return { category: variant.category, collectionIds: variant.collectionIds, lineTotalPaise: variant.pricePaise * item.quantity, productId: variant.productId };
      }),
    );

    const reservationExpiresAt = new Date(
      now.getTime() + RESERVATION_LIFETIME_MS,
    );

    for (let attempt = 0; attempt < MAX_ORDER_NUMBER_ATTEMPTS; attempt += 1) {
      try {
        return await this.orderRepository.createPendingCheckoutOrder({
          brandId: new Types.ObjectId(input.brandId),
          checkoutFingerprint: input.fingerprint,
          checkoutIdempotencyKey: input.input.idempotencyKey,
          customerSnapshot: input.input.contact,
          ...(discount === undefined ? {} : { discountCode: discount.code }),
          discountPaise: discount?.discountPaise ?? 0,
          items,
          orderNumber: `ORD-${now.getUTCFullYear()}-${this.generateOrderSuffix()}`,
          paymentProvider: "demo",
          paymentStatus: "pending",
          reservationExpiresAt,
          shippingAddressSnapshot: {
            city: input.input.address.city,
            countryCode: input.input.address.countryCode,
            line1: input.input.address.line1,
            postalCode: input.input.address.postalCode,
            recipientName: input.input.address.recipientName,
            state: input.input.address.state,
            ...(input.input.address.line2 === undefined
              ? {}
              : { line2: input.input.address.line2 }),
          },
          shippingPaise: 0,
          status: "payment_pending",
          subtotalPaise,
          taxPaise: 0,
          totalPaise: subtotalPaise - (discount?.discountPaise ?? 0),
        });
      } catch (error: unknown) {
        if (!isDuplicateKeyError(error)) throw error;

        const concurrent = await this.orderRepository.findCheckoutOrder(
          input.brandId,
          input.input.idempotencyKey,
        );

        if (concurrent !== null) {
          this.requireMatchingFingerprint(concurrent, input.fingerprint);
          return concurrent;
        }

        if (attempt === MAX_ORDER_NUMBER_ATTEMPTS - 1) throw error;
      }
    }

    throw new Error("Could not allocate a unique order number.");
  }

  private createSnapshotItem(
    item: Readonly<{ productId: string; quantity: number; variantId: string }>,
    variant: CurrentCartVariantRecord | undefined,
  ): OrderSnapshotItem {
    if (variant === undefined || variant.productId !== item.productId) {
      throw new AppError({
        code: ERROR_CODES.CONFLICT,
        message: "A cart item is no longer available. Please review your cart.",
        statusCode: 409,
      });
    }

    if (variant.availableQuantity < item.quantity) {
      throw new AppError({
        code: ERROR_CODES.CONFLICT,
        message: `Only ${variant.availableQuantity} of ${variant.name} is currently available.`,
        statusCode: 409,
      });
    }

    const lineTotalPaise = variant.pricePaise * item.quantity;

    if (!Number.isSafeInteger(lineTotalPaise)) {
      throw new Error("Checkout line total exceeded the safe integer range.");
    }

    return {
      inventoryItemId: new Types.ObjectId(variant.inventoryItemId),
      lineTotalPaise,
      productId: new Types.ObjectId(variant.productId),
      productName: variant.name,
      quantity: item.quantity,
      sku: variant.sku,
      unitPricePaise: variant.pricePaise,
      variant: {
        colour: variant.colour,
        finish: variant.finish,
        material: variant.material,
        title: variant.title,
        ...(variant.size === undefined ? {} : { size: variant.size }),
      },
      variantId: new Types.ObjectId(variant.variantId),
      ...(variant.image === undefined ? {} : { imageUrl: variant.image.url }),
    };
  }

  private async settleInventoryAndOrder(input: Readonly<{
    brandId: string;
    cartId: string;
    order: CheckoutOrderRecord;
    payment: PaymentResult;
  }>): Promise<CheckoutOrderRecord> {
    if (input.payment.paymentStatus === "paid") {
      for (const item of input.order.items) {
        await this.inventoryService.commitSale({
          brandId: input.brandId,
          orderId: input.order._id,
          reservationId: reservationId(
            input.order._id,
            item.inventoryItemId.toString(),
          ),
        });
      }
      await this.discountService.commit(input.brandId, input.order.checkoutIdempotencyKey);
    } else if (
      input.payment.paymentStatus === "failed" ||
      input.payment.paymentStatus === "cancelled"
    ) {
      await this.releaseReservations(
        input.brandId,
        input.order.items.map((item) =>
          reservationId(input.order._id, item.inventoryItemId.toString()),
        ),
      );
      await this.discountService.release(input.brandId, input.order.checkoutIdempotencyKey);
    }

    const settled = await this.orderRepository.recordCheckoutPayment({
      brandId: input.brandId,
      checkoutIdempotencyKey: input.order.checkoutIdempotencyKey,
      now: this.now(),
      payment: input.payment,
    });

    if (settled.paymentStatus === "paid") {
      await this.cartRepository.markConverted({
        brandId: input.brandId,
        cartId: input.cartId,
      });
    }

    return settled;
  }

  private async releaseReservations(
    brandId: string,
    reservationIds: readonly string[],
  ): Promise<void> {
    for (const id of reservationIds) {
      await this.inventoryService.release({ brandId, reservationId: id });
    }
  }

  private createFingerprint(cartId: string, input: GuestCheckoutBody): string {
    return createHash("sha256")
      .update(JSON.stringify({ cartId, input }))
      .digest("hex");
  }

  private requireMatchingFingerprint(
    order: CheckoutOrderRecord,
    fingerprint: string,
  ): void {
    if (order.checkoutFingerprint !== fingerprint) {
      throw new AppError({
        code: ERROR_CODES.CONFLICT,
        message: "Checkout idempotency key was already used with different details.",
        statusCode: 409,
      });
    }
  }

  private toResult(
    order: CheckoutOrderRecord,
    communication: CheckoutCommunicationResult = {},
  ): GuestCheckoutResult {
    return guestCheckoutResultSchema.parse({
      ...(communication.confirmationToken === undefined
        ? {}
        : { confirmationToken: communication.confirmationToken }),
      currency: order.currency,
      discountPaise: order.discountPaise,
      items: order.items.map((item) => ({
        lineTotalPaise: item.lineTotalPaise,
        productName: item.productName,
        quantity: item.quantity,
        unitPricePaise: item.unitPricePaise,
        variant: item.variant,
        ...(item.imageUrl === undefined ? {} : { imageUrl: item.imageUrl }),
      })),
      orderNumber: order.orderNumber,
      orderStatus: order.status,
      paymentStatus: order.paymentStatus,
      shippingPaise: order.shippingPaise,
      subtotalPaise: order.subtotalPaise,
      taxPaise: order.taxPaise,
      totalPaise: order.totalPaise,
    });
  }
}
