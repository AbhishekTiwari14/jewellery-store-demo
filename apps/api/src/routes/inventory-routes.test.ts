import type {
  InventoryCommitSaleInput,
  InventoryManualAdjustInput,
  InventoryReleaseInput,
  InventoryReserveInput,
  InventoryReturnStockInput,
  InventorySetThresholdInput,
} from "@jewellery/contracts";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { createApp } from "../app.js";
import type { ApiEnvironment } from "../config/env.js";
import { createLogger } from "../lib/logger.js";
import type { InventoryMutationRecord } from "../repositories/inventory-repository.js";
import type { InventoryServicePort } from "../services/inventory-service.js";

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

const mutation: InventoryMutationRecord = {
  changed: true,
  inventory: {
    available: 1,
    inventoryItemId: "65a000000000000000000001",
    onHand: 1,
    reserved: 0,
  },
};

function createService(): InventoryServicePort & {
  releaseExpiredReservations: ReturnType<
    typeof vi.fn<
      (limit: number) => Promise<{
        alreadyProcessedCount: number;
        releasedCount: number;
        scannedCount: number;
      }>
    >
  >;
} {
  return {
    commitSale: vi.fn(
      async (_input: InventoryCommitSaleInput) => mutation,
    ),
    manualAdjust: vi.fn(
      async (_input: InventoryManualAdjustInput) => mutation,
    ),
    release: vi.fn(async (_input: InventoryReleaseInput) => mutation),
    releaseExpiredReservations: vi.fn(async () => ({
      alreadyProcessedCount: 0,
      releasedCount: 2,
      scannedCount: 2,
    })),
    reserve: vi.fn(async (_input: InventoryReserveInput) => mutation),
    setLowStockThreshold: vi.fn(
      async (_input: InventorySetThresholdInput) => ({
        changed: true,
        inventory: mutation.inventory,
        lowStockThreshold: 2,
      }),
    ),
    returnStock: vi.fn(
      async (_input: InventoryReturnStockInput) => mutation,
    ),
  };
}

function createTestApp(service: InventoryServicePort) {
  return createApp(environment, {
    databaseReadinessProbe: () => true,
    inventoryService: service,
    logger: createLogger(environment),
  });
}

describe("expired inventory reservation route", () => {
  it("runs a bounded cleanup batch and returns its summary", async () => {
    const service = createService();
    const response = await request(createTestApp(service))
      .post("/api/v1/inventory/reservations/release-expired")
      .send({})
      .expect(200);

    expect(response.body).toEqual({
      data: {
        alreadyProcessedCount: 0,
        releasedCount: 2,
        scannedCount: 2,
      },
      success: true,
    });
    expect(service.releaseExpiredReservations).toHaveBeenCalledWith(100);
  });

  it("rejects invalid limits before invoking the service", async () => {
    const service = createService();
    const response = await request(createTestApp(service))
      .post("/api/v1/inventory/reservations/release-expired")
      .send({ limit: 501 })
      .expect(400);

    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(service.releaseExpiredReservations).not.toHaveBeenCalled();
  });
});
