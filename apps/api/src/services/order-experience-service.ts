import { createHash, createHmac, timingSafeEqual } from "node:crypto";

import {
  ERROR_CODES,
  orderConfirmationBodySchema,
  publicOrderExperienceSchema,
  publicOrderTrackingBodySchema,
  type OrderConfirmationBody,
  type PublicOrderExperience,
  type PublicOrderTrackingBody,
} from "@jewellery/contracts";
import type { Logger } from "pino";

import { AppError } from "../errors/app-error.js";
import {
  EmailDeliveryRepository,
  type EmailDeliveryRepositoryPort,
  type EmailDeliveryType,
} from "../repositories/email-delivery-repository.js";
import {
  OrderBrandRepository,
  type OrderBrandRepositoryPort,
} from "../repositories/order-brand-repository.js";
import {
  OrderRepository,
  type CheckoutOrderRecord,
  type OrderRepositoryPort,
} from "../repositories/order-repository.js";
import {
  renderOrderConfirmationEmail,
  renderPaymentFailureEmail,
} from "./email-templates.js";
import type { EmailMessage, EmailProvider } from "./email-provider.js";

const CONFIRMATION_ACCESS_LIFETIME_MS = 24 * 60 * 60 * 1_000;

export type CheckoutCommunicationResult = Readonly<{
  confirmationToken?: string;
}>;

export interface OrderExperienceServicePort {
  afterCheckout(order: CheckoutOrderRecord): Promise<CheckoutCommunicationResult>;
  confirm(input: OrderConfirmationBody): Promise<PublicOrderExperience>;
  track(input: PublicOrderTrackingBody): Promise<PublicOrderExperience>;
}

type OrderExperienceServiceOptions = Readonly<{
  brandRepository?: OrderBrandRepositoryPort;
  deliveryRepository?: EmailDeliveryRepositoryPort;
  emailProvider: EmailProvider;
  logger: Logger;
  now?: () => Date;
  orderRepository?: OrderRepositoryPort;
  storefrontUrl: string;
  tokenSecret: string;
}>;

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function securelyEqual(left: string, right: string): boolean {
  return timingSafeEqual(
    createHash("sha256").update(left).digest(),
    createHash("sha256").update(right).digest(),
  );
}

function safeErrorCode(error: unknown): string {
  if (error instanceof Error && error.name.length > 0) {
    return error.name.slice(0, 100);
  }
  return "UnknownEmailProviderError";
}

export class OrderExperienceService implements OrderExperienceServicePort {
  private readonly brandRepository: OrderBrandRepositoryPort;
  private readonly deliveryRepository: EmailDeliveryRepositoryPort;
  private readonly emailProvider: EmailProvider;
  private readonly logger: Logger;
  private readonly now: () => Date;
  private readonly orderRepository: OrderRepositoryPort;
  private readonly storefrontUrl: string;
  private readonly tokenSecret: string;

  public constructor(options: OrderExperienceServiceOptions) {
    this.brandRepository = options.brandRepository ?? new OrderBrandRepository();
    this.deliveryRepository =
      options.deliveryRepository ?? new EmailDeliveryRepository();
    this.emailProvider = options.emailProvider;
    this.logger = options.logger;
    this.now = options.now ?? (() => new Date());
    this.orderRepository = options.orderRepository ?? new OrderRepository();
    this.storefrontUrl = options.storefrontUrl;
    this.tokenSecret = options.tokenSecret;
  }

  public async afterCheckout(
    order: CheckoutOrderRecord,
  ): Promise<CheckoutCommunicationResult> {
    if (order.paymentStatus === "paid") {
      const confirmationToken = this.createConfirmationToken(order._id);
      await this.orderRepository.ensureConfirmationAccess({
        brandId: order.brandId,
        expiresAt: new Date(
          this.now().getTime() + CONFIRMATION_ACCESS_LIFETIME_MS,
        ),
        orderId: order._id,
        tokenHash: sha256(confirmationToken),
      });
      await this.sendOrderEmail(order, "order_confirmation", confirmationToken);
      return { confirmationToken };
    }

    if (
      order.paymentStatus === "failed" ||
      order.paymentStatus === "cancelled"
    ) {
      await this.sendOrderEmail(order, "payment_failure");
    }

    return {};
  }

  public async confirm(
    input: OrderConfirmationBody,
  ): Promise<PublicOrderExperience> {
    const parsed = orderConfirmationBodySchema.parse(input);
    const order = await this.orderRepository.findOrderByConfirmationTokenHash(
      sha256(parsed.token),
      this.now(),
    );

    if (order === null) throw this.accessDenied();
    return this.toPublicOrder(order);
  }

  public async track(
    input: PublicOrderTrackingBody,
  ): Promise<PublicOrderExperience> {
    const parsed = publicOrderTrackingBodySchema.parse(input);
    const activeBrandId = await this.brandRepository.findActiveBrandId();
    const order =
      activeBrandId === null
        ? null
        : await this.orderRepository.findOrderByNumber(
            activeBrandId,
            parsed.orderNumber,
          );
    const suppliedVerifier = parsed.email ?? parsed.phone ?? "";
    const expectedVerifier =
      parsed.email === undefined
        ? order?.customerSnapshot.phone ?? "invalid-phone"
        : order?.customerSnapshot.email ?? "invalid-email";

    if (order === null || !securelyEqual(suppliedVerifier, expectedVerifier)) {
      throw this.accessDenied();
    }

    return this.toPublicOrder(order);
  }

  private createConfirmationToken(orderId: string): string {
    return createHmac("sha256", this.tokenSecret)
      .update(`order-confirmation:${orderId}`)
      .digest("base64url");
  }

  private async sendOrderEmail(
    order: CheckoutOrderRecord,
    type: EmailDeliveryType,
    confirmationToken?: string,
  ): Promise<void> {
    const idempotencyKey = `${type}/${order._id}`;

    try {
      const claimed = await this.deliveryRepository.claim({
        brandId: order.brandId,
        idempotencyKey,
        now: this.now(),
        orderId: order._id,
        provider: this.emailProvider.name,
        recipientHash: sha256(order.customerSnapshot.email),
        type,
      });

      if (!claimed) return;

      const brand = await this.brandRepository.findEmailBrand(order.brandId);

      if (brand === null) {
        throw new Error("Order email brand configuration is unavailable.");
      }

      let message: Omit<EmailMessage, "idempotencyKey" | "to">;

      if (type === "order_confirmation") {
        if (confirmationToken === undefined) {
          throw new Error("A confirmation token is required for confirmation email.");
        }
        message = renderOrderConfirmationEmail({
          brand,
          confirmationUrl: `${this.storefrontUrl}/order-confirmation?token=${encodeURIComponent(confirmationToken)}`,
          order,
        });
      } else {
        message = renderPaymentFailureEmail({
          brand,
          order,
          storefrontUrl: this.storefrontUrl,
        });
      }

      const sent = await this.emailProvider.send({
        ...message,
        idempotencyKey,
        to: order.customerSnapshot.email,
      });
      await this.deliveryRepository.markSent({
        brandId: order.brandId,
        idempotencyKey,
        now: this.now(),
        providerMessageId: sent.messageId,
      });
    } catch (error: unknown) {
      try {
        await this.deliveryRepository.markFailed({
          brandId: order.brandId,
          errorCode: safeErrorCode(error),
          idempotencyKey,
          now: this.now(),
        });
      } catch (deliveryRecordError: unknown) {
        this.logger.error(
          { err: deliveryRecordError, idempotencyKey, orderId: order._id },
          "Email failure could not be recorded",
        );
      }
      this.logger.error(
        { err: error, idempotencyKey, orderId: order._id },
        "Order email delivery failed",
      );
    }
  }

  private accessDenied(): AppError {
    return new AppError({
      code: ERROR_CODES.NOT_FOUND,
      message: "Order details could not be verified.",
      statusCode: 404,
    });
  }

  private toPublicOrder(order: CheckoutOrderRecord): PublicOrderExperience {
    const paymentFailed =
      order.paymentStatus === "failed" || order.paymentStatus === "cancelled";
    const paymentComplete = [
      "paid",
      "partially_refunded",
      "refunded",
    ].includes(order.paymentStatus);
    const fulfilmentLabels = [
      "Order confirmed",
      "Preparing your order",
      "Packed with care",
      "On its way",
      "Delivered",
    ] as const;
    const fulfilmentIndex = {
      delivered: 4,
      packed: 2,
      processing: 1,
      returned: 4,
      shipped: 3,
      unfulfilled: 1,
    }[order.fulfilmentStatus];

    return publicOrderExperienceSchema.parse({
      createdAt: order.createdAt.toISOString(),
      currency: order.currency,
      discountPaise: order.discountPaise,
      fulfilmentStatus: order.fulfilmentStatus,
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
      ...(order.placedAt === undefined
        ? {}
        : { placedAt: order.placedAt.toISOString() }),
      shippingPaise: order.shippingPaise,
      subtotalPaise: order.subtotalPaise,
      taxPaise: order.taxPaise,
      timeline: {
        fulfilment: fulfilmentLabels.map((label, index) => ({
          label,
          state:
            order.fulfilmentStatus === "returned" && index === 4
              ? "failed"
              : index < fulfilmentIndex
                ? "completed"
                : index === fulfilmentIndex
                  ? "current"
                  : "upcoming",
          ...(index === 0 && order.placedAt !== undefined
            ? { occurredAt: order.placedAt.toISOString() }
            : {}),
        })),
        payment: [
          {
            label: "Order received",
            occurredAt: order.createdAt.toISOString(),
            state: "completed",
          },
          {
            label: paymentComplete
              ? "Payment confirmed"
              : paymentFailed
                ? "Payment not completed"
                : "Payment pending",
            state: paymentComplete
              ? "completed"
              : paymentFailed
                ? "failed"
                : "current",
            ...(paymentComplete && order.placedAt !== undefined
              ? { occurredAt: order.placedAt.toISOString() }
              : paymentFailed && order.cancelledAt !== undefined
                ? { occurredAt: order.cancelledAt.toISOString() }
                : {}),
          },
        ],
      },
      totalPaise: order.totalPaise,
    });
  }
}
