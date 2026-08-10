import { ANALYTICS_EVENT_NAMES } from "@jewellery/analytics";
import { Types } from "mongoose";
import pino from "pino";
import { describe, expect, it, vi } from "vitest";

import type { PublicBrandDocument } from "../repositories/brand-config-repository.js";
import type {
  AnalyticsEventCreateInput,
  AnalyticsRepositoryPort,
} from "../repositories/analytics-repository.js";
import type { CheckoutOrderRecord } from "../repositories/order-repository.js";
import { AnalyticsService } from "./analytics-service.js";
import type { AnalyticsForwarder } from "./mixpanel-node-adapter.js";

const brandId = new Types.ObjectId();
const brandRepository = {
  findActiveBrand: async () =>
    ({
      _id: brandId,
      features: { analyticsEnabled: true },
    }) as unknown as PublicBrandDocument,
};

class FakeAnalyticsRepository implements AnalyticsRepositoryPort {
  public readonly events: AnalyticsEventCreateInput[] = [];
  private readonly sourceKeys = new Set<string>();

  public async createEvent(input: AnalyticsEventCreateInput): Promise<boolean> {
    if (this.sourceKeys.has(input.sourceKey)) return false;
    this.sourceKeys.add(input.sourceKey);
    this.events.push(input);
    return true;
  }
}

function paidOrder(): CheckoutOrderRecord {
  return {
    _id: new Types.ObjectId().toString(),
    brandId: brandId.toString(),
    checkoutFingerprint: "fingerprint",
    checkoutIdempotencyKey: "checkout_analytics_test_0001",
    createdAt: new Date("2026-08-10T10:00:00.000Z"),
    currency: "INR",
    customerSnapshot: {
      email: "private@example.test",
      name: "Private Customer",
      phone: "+919876543210",
    },
    discountPaise: 25_000,
    fulfilmentStatus: "unfulfilled",
    items: [
      {
        inventoryItemId: new Types.ObjectId(),
        lineTotalPaise: 200_000,
        productId: new Types.ObjectId(),
        productName: "Server-priced ring",
        quantity: 2,
        sku: "SERVER-RING-01",
        unitPricePaise: 100_000,
        variant: {
          colour: "Gold",
          finish: "Polished",
          material: "Gold vermeil",
          title: "Gold",
        },
        variantId: new Types.ObjectId(),
      },
    ],
    orderNumber: "ORD-ANALYTICS-001",
    paymentStatus: "paid",
    placedAt: new Date("2026-08-10T10:01:00.000Z"),
    reservationExpiresAt: new Date("2026-08-10T10:15:00.000Z"),
    shippingPaise: 0,
    status: "confirmed",
    subtotalPaise: 200_000,
    taxPaise: 0,
    totalPaise: 175_000,
  };
}

describe("AnalyticsService", () => {
  it("stores only properties allowed for the selected client event", async () => {
    const repository = new FakeAnalyticsRepository();
    const service = new AnalyticsService({
      brandRepository,
      logger: pino({ enabled: false }),
      repository,
    });

    await service.recordClientEvent({
      anonymousId: "9f1522d4-29d7-4c08-af84-8aa0a3808498",
      eventId: "8c14c6d7-f43e-4fc5-93bf-09bddf89bcc2",
      name: ANALYTICS_EVENT_NAMES.PRODUCT_VIEWED,
      properties: {
        phone: "+919876543210",
        pricePaise: 1,
        productId: "64f1234567890abcdef12345",
        slug: "server-ring",
      },
      sessionId: "71c47b0f-f25e-40d6-a7ea-41a0dce16fab",
    });

    expect(repository.events[0]?.properties).toEqual({
      productId: "64f1234567890abcdef12345",
      slug: "server-ring",
    });
  });

  it("forwards idempotent purchase values derived from the stored order", async () => {
    const repository = new FakeAnalyticsRepository();
    const forwarder: AnalyticsForwarder = { track: vi.fn().mockResolvedValue(undefined) };
    const service = new AnalyticsService({
      brandRepository,
      forwarder,
      logger: pino({ enabled: false }),
      repository,
    });
    const order = paidOrder();

    await service.recordCheckoutOutcome(order);
    await service.recordCheckoutOutcome(order);

    expect(repository.events).toHaveLength(1);
    expect(repository.events[0]).toMatchObject({
      name: ANALYTICS_EVENT_NAMES.ORDER_COMPLETED,
      properties: {
        currency: "INR",
        discountPaise: 25_000,
        itemCount: 2,
        orderId: order._id,
        orderNumber: "ORD-ANALYTICS-001",
        shippingPaise: 0,
        subtotalPaise: 200_000,
        taxPaise: 0,
        totalPaise: 175_000,
      },
      source: "server",
    });
    expect(forwarder.track).toHaveBeenCalledTimes(1);
  });
});
