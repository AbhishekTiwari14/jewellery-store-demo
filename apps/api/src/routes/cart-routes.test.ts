import {
  ERROR_CODES,
  publicCartSchema,
  type AddCartItemBody,
  type UpdateCartItemBody,
} from "@jewellery/contracts";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { createApp } from "../app.js";
import type { ApiEnvironment } from "../config/env.js";
import { createLogger } from "../lib/logger.js";
import type {
  CartServicePort,
  CartSession,
} from "../services/cart-service.js";

const environment: ApiEnvironment = {
  corsAllowedOrigins: ["https://store.example.test"],
  demoMode: true,
  paymentMode: "demo",
  logLevel: "silent",
  mongodbUri: "mongodb://127.0.0.1:27017/jewellery-test",
  nodeEnvironment: "test",
  orderAccessTokenSecret: "test-order-access-secret-with-at-least-32-characters",
  port: 4000,
  rateLimitMax: 1_000,
  rateLimitWindowMs: 60_000,
  storefrontUrl: "https://store.example.test",
  trustProxyHops: 0,
};
const cartId = "A".repeat(43);
const variantId = "65a000000000000000000003";
const session: CartSession = {
  cart: publicCartSchema.parse({
    currency: "INR",
    hasInvalidItems: false,
    itemCount: 0,
    items: [],
    subtotalPaise: 0,
  }),
  cartId,
  expiresAt: new Date("2026-09-07T00:00:00.000Z"),
};

function createService(): CartServicePort & {
  addItem: ReturnType<
    typeof vi.fn<
      (cartId: string | undefined, input: AddCartItemBody) => Promise<CartSession>
    >
  >;
  getCart: ReturnType<
    typeof vi.fn<(cartId: string | undefined) => Promise<CartSession>>
  >;
  removeItem: ReturnType<
    typeof vi.fn<
      (cartId: string | undefined, variantId: string) => Promise<CartSession>
    >
  >;
  updateItem: ReturnType<
    typeof vi.fn<
      (
        cartId: string | undefined,
        variantId: string,
        input: UpdateCartItemBody,
      ) => Promise<CartSession>
    >
  >;
} {
  return {
    addItem: vi.fn(async () => session),
    getCart: vi.fn(async () => session),
    removeItem: vi.fn(async () => session),
    updateItem: vi.fn(async () => session),
  };
}

function createTestApp(service: CartServicePort, config = environment) {
  return createApp(config, {
    cartService: service,
    databaseReadinessProbe: () => true,
    logger: createLogger(config),
  });
}

describe("anonymous cart routes", () => {
  it("creates and reuses an HttpOnly anonymous cart cookie", async () => {
    const service = createService();
    const agent = request.agent(createTestApp(service));
    const initial = await agent.get("/api/v1/cart").expect(200);

    expect(initial.body.data).toEqual(session.cart);
    expect(initial.headers["set-cookie"]?.[0]).toContain(
      "jewellery_cart_id=",
    );
    expect(initial.headers["set-cookie"]?.[0]).toContain("HttpOnly");
    expect(initial.headers["set-cookie"]?.[0]).toContain("SameSite=Lax");

    await agent
      .post("/api/v1/cart/items")
      .send({ quantity: 1, variantId })
      .expect(200);

    expect(service.addItem).toHaveBeenCalledWith(cartId, {
      quantity: 1,
      variantId,
    });
  });

  it("rejects browser-supplied prices and totals", async () => {
    const service = createService();
    const response = await request(createTestApp(service))
      .post("/api/v1/cart/items")
      .send({
        pricePaise: 1,
        quantity: 1,
        subtotalPaise: 1,
        variantId,
      })
      .expect(400);

    expect(response.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    expect(service.addItem).not.toHaveBeenCalled();
  });

  it("validates update identifiers and quantities before the service", async () => {
    const service = createService();
    const invalidId = await request(createTestApp(service))
      .patch("/api/v1/cart/items/not-an-id")
      .send({ quantity: 2 })
      .expect(400);
    const invalidQuantity = await request(createTestApp(service))
      .patch(`/api/v1/cart/items/${variantId}`)
      .send({ quantity: 0 })
      .expect(400);

    expect(invalidId.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    expect(invalidQuantity.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    expect(service.updateItem).not.toHaveBeenCalled();
  });

  it("uses Secure SameSite=None cookies in production", async () => {
    const service = createService();
    const response = await request(
      createTestApp(service, {
        ...environment,
        nodeEnvironment: "production",
      }),
    )
      .get("/api/v1/cart")
      .expect(200);
    const cookie = response.headers["set-cookie"]?.[0];

    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=None");
    expect(cookie).toContain("Secure");
  });
});
