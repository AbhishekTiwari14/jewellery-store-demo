import {
  ANALYTICS_EVENT_NAMES,
  sanitizeClientAnalyticsProperties,
  sanitizeTrustedAnalyticsProperties,
} from "@jewellery/analytics";
import {
  clientAnalyticsEventResultSchema,
  type ClientAnalyticsEventInput,
  type ClientAnalyticsEventResult,
} from "@jewellery/contracts";
import type { Logger } from "pino";

import { ERROR_CODES } from "@jewellery/contracts";
import { AppError } from "../errors/app-error.js";
import {
  AnalyticsRepository,
  safeAnalyticsProperties,
  type AnalyticsRepositoryPort,
} from "../repositories/analytics-repository.js";
import {
  BrandConfigRepository,
  type BrandConfigRepositoryPort,
} from "../repositories/brand-config-repository.js";
import type { CheckoutOrderRecord } from "../repositories/order-repository.js";
import { logger as defaultLogger } from "../lib/logger.js";
import type { AnalyticsForwarder } from "./mixpanel-node-adapter.js";

export interface AnalyticsServicePort {
  recordClientEvent(input: ClientAnalyticsEventInput): Promise<ClientAnalyticsEventResult>;
  recordCheckoutOutcome(order: CheckoutOrderRecord): Promise<void>;
}

type AnalyticsServiceOptions = Readonly<{
  brandRepository?: BrandConfigRepositoryPort;
  forwarder?: AnalyticsForwarder;
  logger?: Logger;
  now?: () => Date;
  repository?: AnalyticsRepositoryPort;
}>;

export class AnalyticsService implements AnalyticsServicePort {
  private readonly brandRepository: BrandConfigRepositoryPort;
  private readonly forwarder: AnalyticsForwarder | undefined;
  private readonly logger: Logger;
  private readonly now: () => Date;
  private readonly repository: AnalyticsRepositoryPort;

  public constructor(options: AnalyticsServiceOptions = {}) {
    this.brandRepository = options.brandRepository ?? new BrandConfigRepository();
    this.forwarder = options.forwarder;
    this.logger = options.logger ?? defaultLogger;
    this.now = options.now ?? (() => new Date());
    this.repository = options.repository ?? new AnalyticsRepository();
  }

  public async recordClientEvent(
    input: ClientAnalyticsEventInput,
  ): Promise<ClientAnalyticsEventResult> {
    const brand = await this.brandRepository.findActiveBrand();
    if (brand === null || !brand.features.analyticsEnabled) {
      throw new AppError({
        code: ERROR_CODES.CONFLICT,
        message: "Analytics is not enabled for this storefront.",
        statusCode: 409,
      });
    }
    const properties = safeAnalyticsProperties(
      sanitizeClientAnalyticsProperties(input.name, input.properties),
    );
    await this.repository.createEvent({
      anonymousId: input.anonymousId,
      brandId: brand._id.toString(),
      eventId: input.eventId,
      name: input.name,
      occurredAt: this.now(),
      properties,
      sessionId: input.sessionId,
      source: "client",
      sourceKey: `client:${input.eventId}`,
    });
    return clientAnalyticsEventResultSchema.parse({
      accepted: true,
      eventId: input.eventId,
    });
  }

  public async recordCheckoutOutcome(order: CheckoutOrderRecord): Promise<void> {
    if (
      order.paymentStatus !== "paid" &&
      order.paymentStatus !== "failed" &&
      order.paymentStatus !== "cancelled"
    ) {
      return;
    }
    const name =
      order.paymentStatus === "paid"
        ? ANALYTICS_EVENT_NAMES.ORDER_COMPLETED
        : ANALYTICS_EVENT_NAMES.PAYMENT_FAILED;
    const common = {
      currency: order.currency,
      discountPaise: order.discountPaise,
      itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
      orderId: order._id.toString(),
      orderNumber: order.orderNumber,
      shippingPaise: order.shippingPaise,
      subtotalPaise: order.subtotalPaise,
      taxPaise: order.taxPaise,
      totalPaise: order.totalPaise,
    };
    const parsedProperties =
      name === ANALYTICS_EVENT_NAMES.ORDER_COMPLETED
        ? sanitizeTrustedAnalyticsProperties(name, common)
        : sanitizeTrustedAnalyticsProperties(name, {
            ...common,
            paymentStatus: order.paymentStatus,
          });
    const properties = safeAnalyticsProperties(parsedProperties);
    const eventId = `order-${order._id}-${order.paymentStatus}`;
    let created: boolean;
    try {
      created = await this.repository.createEvent({
        brandId: order.brandId.toString(),
        eventId,
        name,
        occurredAt: order.placedAt ?? this.now(),
        properties,
        source: "server",
        sourceKey: eventId,
      });
    } catch (error: unknown) {
      this.logger.error(
        { err: error, eventId, eventName: name },
        "Trusted analytics persistence failed",
      );
      return;
    }
    if (!created || this.forwarder === undefined) return;
    try {
      await this.forwarder.track({
        distinctId: `order:${order._id}`,
        eventId,
        name,
        occurredAt: order.placedAt ?? this.now(),
        properties,
      });
    } catch (error: unknown) {
      this.logger.warn(
        { err: error, eventId, eventName: name },
        "Mixpanel analytics forwarding failed",
      );
    }
  }
}
