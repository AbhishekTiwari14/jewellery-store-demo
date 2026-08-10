import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Types } from "mongoose";

import {
  connectToDatabase,
  disconnectFromDatabase,
} from "../db/connection.js";
import {
  InventoryItemModel,
  InventoryMovementModel,
  InventoryReservationModel,
} from "../models/index.js";
import { InventoryRepository } from "../repositories/inventory-repository.js";
import { InventoryService } from "./inventory-service.js";

let mongoServer: MongoMemoryReplSet | undefined;
let now = new Date("2026-08-09T06:00:00.000Z");
let repository: InventoryRepository;
let service: InventoryService;

beforeAll(async () => {
  mongoServer = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  await connectToDatabase(mongoServer.getUri("jewellery-step8-inventory-tests"));
  await Promise.all([
    InventoryItemModel.init(),
    InventoryMovementModel.init(),
    InventoryReservationModel.init(),
  ]);
  repository = new InventoryRepository();
  service = new InventoryService(repository, { now: () => now });
}, 600_000);

beforeEach(async () => {
  now = new Date("2026-08-09T06:00:00.000Z");
  await InventoryReservationModel.collection.deleteMany({});
  await InventoryMovementModel.collection.deleteMany({});
  await InventoryItemModel.collection.deleteMany({});
});

afterAll(async () => {
  await disconnectFromDatabase();

  if (mongoServer !== undefined) await mongoServer.stop();
});

async function createInventory(onHand: number, reserved = 0) {
  const brandId = new Types.ObjectId();
  const operationId = new Types.ObjectId().toString();
  const item = await repository.createItemWithOpeningBalance({
    brandId,
    lowStockThreshold: 1,
    onHand,
    reserved,
    sku: `STEP8-${operationId.toUpperCase()}`,
    sourceKey: `step8-opening:${operationId}`,
  });

  return { brandId: brandId.toString(), inventoryItemId: item._id.toString() };
}

function reservationInput(
  inventory: Awaited<ReturnType<typeof createInventory>>,
  reservationId: string,
  quantity = 1,
) {
  return {
    ...inventory,
    expiresAt: new Date(now.getTime() + 10 * 60_000),
    quantity,
    referenceId: `checkout-${reservationId}`,
    referenceType: "checkout" as const,
    reservationId,
  };
}

describe("InventoryService with transactional MongoDB repository", () => {
  it("allows only one of two concurrent requests to reserve the final unit", async () => {
    const inventory = await createInventory(1);
    const results = await Promise.allSettled([
      service.reserve(reservationInput(inventory, "reserve_final_a")),
      service.reserve(reservationInput(inventory, "reserve_final_b")),
    ]);
    const successes = results.filter((result) => result.status === "fulfilled");
    const failures = results.filter((result) => result.status === "rejected");
    const item = await InventoryItemModel.findById(inventory.inventoryItemId)
      .lean()
      .exec();

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({
      reason: { code: "CONFLICT", statusCode: 409 },
    });
    expect(item).toMatchObject({ onHand: 1, reserved: 1 });
    await expect(
      InventoryReservationModel.countDocuments({ status: "active" }),
    ).resolves.toBe(1);
    await expect(
      InventoryMovementModel.countDocuments({ type: "reservation" }),
    ).resolves.toBe(1);
  });

  it("releases a reservation idempotently with one ledger movement", async () => {
    const inventory = await createInventory(2);
    const input = reservationInput(inventory, "release_idempotent");
    await service.reserve(input);

    const first = await service.release({
      brandId: inventory.brandId,
      reservationId: input.reservationId,
    });
    const second = await service.release({
      brandId: inventory.brandId,
      reservationId: input.reservationId,
    });

    expect(first).toMatchObject({
      changed: true,
      inventory: { available: 2, onHand: 2, reserved: 0 },
      reservation: { status: "released" },
    });
    expect(second).toMatchObject({ changed: false });
    await expect(
      InventoryMovementModel.countDocuments({
        sourceKey: `reservation-release:${input.reservationId}`,
      }),
    ).resolves.toBe(1);
  });

  it("commits a sale idempotently and rejects an expired commit", async () => {
    const inventory = await createInventory(3);
    const input = reservationInput(inventory, "commit_idempotent", 2);
    await service.reserve(input);

    const first = await service.commitSale({
      brandId: inventory.brandId,
      orderId: "order-0001",
      reservationId: input.reservationId,
    });
    const second = await service.commitSale({
      brandId: inventory.brandId,
      orderId: "order-0001",
      reservationId: input.reservationId,
    });

    expect(first).toMatchObject({
      changed: true,
      inventory: { available: 1, onHand: 1, reserved: 0 },
      reservation: { status: "committed" },
    });
    expect(second).toMatchObject({ changed: false });
    await expect(
      InventoryMovementModel.countDocuments({
        sourceKey: `sale:${input.reservationId}`,
      }),
    ).resolves.toBe(1);

    const expiringInventory = await createInventory(1);
    const expiring = reservationInput(
      expiringInventory,
      "commit_expired_reservation",
    );
    await service.reserve(expiring);
    now = new Date(expiring.expiresAt.getTime() + 1);

    await expect(
      service.commitSale({
        brandId: expiringInventory.brandId,
        orderId: "order-expired",
        reservationId: expiring.reservationId,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT", statusCode: 409 });
  });

  it("releases expired reservations once across repeated cleanup calls", async () => {
    const inventory = await createInventory(2);
    const input = reservationInput(inventory, "cleanup_expired");
    await service.reserve(input);
    now = new Date(input.expiresAt.getTime() + 1);

    await expect(service.releaseExpiredReservations(100)).resolves.toEqual({
      alreadyProcessedCount: 0,
      releasedCount: 1,
      scannedCount: 1,
    });
    await expect(service.releaseExpiredReservations(100)).resolves.toEqual({
      alreadyProcessedCount: 0,
      releasedCount: 0,
      scannedCount: 0,
    });
    await expect(
      InventoryMovementModel.countDocuments({
        sourceKey: `reservation-release:${input.reservationId}`,
      }),
    ).resolves.toBe(1);
  });

  it("records idempotent returns and guarded manual adjustments", async () => {
    const inventory = await createInventory(5);
    const returned = {
      ...inventory,
      operationId: "return_operation_0001",
      orderId: "order-return-0001",
      quantity: 2,
    };
    const adjusted = {
      ...inventory,
      delta: -3,
      note: "Corrected verified showroom count.",
      operationId: "manual_operation_0001",
    };

    await expect(service.returnStock(returned)).resolves.toMatchObject({
      changed: true,
      inventory: { onHand: 7, reserved: 0 },
    });
    await expect(service.returnStock(returned)).resolves.toMatchObject({
      changed: false,
      inventory: { onHand: 7, reserved: 0 },
    });
    await expect(service.manualAdjust(adjusted)).resolves.toMatchObject({
      changed: true,
      inventory: { onHand: 4, reserved: 0 },
    });
    await expect(service.manualAdjust(adjusted)).resolves.toMatchObject({
      changed: false,
      inventory: { onHand: 4, reserved: 0 },
    });
    await expect(
      service.manualAdjust({
        ...adjusted,
        note: "A different audit reason for the same operation.",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT", statusCode: 409 });
    await expect(
      service.manualAdjust({
        ...adjusted,
        delta: -5,
        operationId: "manual_invalid_0002",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT", statusCode: 409 });
    await expect(
      InventoryMovementModel.countDocuments({
        type: { $in: ["return", "manual_adjustment"] },
      }),
    ).resolves.toBe(2);
  });

  it("records actor-attributed threshold changes as immutable movements", async () => {
    const inventory = await createInventory(5);
    const actorAdminUserId = new Types.ObjectId().toString();
    const input = {
      ...inventory,
      actorAdminUserId,
      lowStockThreshold: 3,
      operationId: "threshold_operation_0001",
      reason: "Raised after a verified seasonal demand review.",
    };

    await expect(service.setLowStockThreshold(input)).resolves.toMatchObject({
      changed: true,
      inventory: { onHand: 5, reserved: 0 },
      lowStockThreshold: 3,
    });
    await expect(service.setLowStockThreshold(input)).resolves.toMatchObject({
      changed: false,
      lowStockThreshold: 3,
    });
    await expect(
      service.setLowStockThreshold({ ...input, lowStockThreshold: 4 }),
    ).rejects.toMatchObject({ code: "CONFLICT", statusCode: 409 });

    const movement = await InventoryMovementModel.findOne({
      sourceKey: "threshold-change:threshold_operation_0001",
    })
      .lean()
      .exec();
    expect(movement).toMatchObject({
      lowStockThresholdAfter: 3,
      note: input.reason,
      onHandDelta: 0,
      reservedDelta: 0,
      type: "threshold_change",
    });
    expect(movement?.actorAdminUserId?.toString()).toBe(actorAdminUserId);
    await expect(
      InventoryMovementModel.updateOne(
        { _id: movement?._id },
        { $set: { note: "Tampered reason" } },
      ).exec(),
    ).rejects.toThrow("immutable ledger records");
  });
});
