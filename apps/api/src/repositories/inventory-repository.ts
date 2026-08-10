import type {
  InventoryCommitSaleInput,
  InventoryManualAdjustInput,
  InventoryReleaseInput,
  InventoryReserveInput,
  InventoryReturnStockInput,
  InventoryReservationStatus,
  InventorySetThresholdInput,
  InventoryMovementType,
} from "@jewellery/contracts";
import mongoose, {
  type ClientSession,
  type HydratedDocument,
  Types,
} from "mongoose";

import {
  calculateAvailableStock,
  InventoryItemModel,
  type InventoryItem,
  InventoryMovementModel,
  type InventoryMovement,
  InventoryReservationModel,
} from "../models/index.js";

export type InventoryItemCreateInput = Readonly<{
  brandId: Types.ObjectId;
  lowStockThreshold: number;
  onHand: number;
  reserved: number;
  sku: string;
}>;

export type InventoryItemWithOpeningBalanceInput = InventoryItemCreateInput &
  Readonly<{
    note?: string;
    sourceKey: string;
  }>;

export type InventoryMovementCreateInput = Readonly<{
  actorAdminUserId?: Types.ObjectId;
  brandId: Types.ObjectId;
  inventoryItemId: Types.ObjectId;
  lowStockThresholdAfter?: number;
  note?: string;
  occurredAt?: Date;
  onHandAfter: number;
  onHandDelta: number;
  referenceId?: string;
  referenceType?: "checkout" | "manual" | "order" | "purchase" | "seed";
  reservedAfter: number;
  reservedDelta: number;
  sourceKey: string;
  type: InventoryMovementType;
}>;

export type InventoryState = Readonly<{
  available: number;
  inventoryItemId: string;
  onHand: number;
  reserved: number;
}>;

export type InventoryReservationRecord = Readonly<{
  brandId: string;
  committedReferenceId?: string;
  expiresAt: Date;
  inventoryItemId: string;
  quantity: number;
  referenceId: string;
  referenceType: "checkout" | "order";
  reservationId: string;
  status: InventoryReservationStatus;
}>;

export type InventoryMutationRecord = Readonly<{
  changed: boolean;
  inventory: InventoryState;
  reservation?: InventoryReservationRecord;
}>;

export type InventoryThresholdMutationRecord = Readonly<{
  changed: boolean;
  inventory: InventoryState;
  lowStockThreshold: number;
}>;

export type ExpiredReservationRecord = Readonly<{
  brandId: string;
  reservationId: string;
}>;

export const INVENTORY_REPOSITORY_ERROR_CODES = {
  IDEMPOTENCY_CONFLICT: "IDEMPOTENCY_CONFLICT",
  INSUFFICIENT_AVAILABLE: "INSUFFICIENT_AVAILABLE",
  INVALID_STOCK_STATE: "INVALID_STOCK_STATE",
  INVENTORY_NOT_FOUND: "INVENTORY_NOT_FOUND",
  RESERVATION_EXPIRED: "RESERVATION_EXPIRED",
  RESERVATION_NOT_FOUND: "RESERVATION_NOT_FOUND",
  RESERVATION_STATE_CONFLICT: "RESERVATION_STATE_CONFLICT",
} as const;
export type InventoryRepositoryErrorCode =
  (typeof INVENTORY_REPOSITORY_ERROR_CODES)[keyof typeof INVENTORY_REPOSITORY_ERROR_CODES];

export class InventoryRepositoryError extends Error {
  public readonly code: InventoryRepositoryErrorCode;

  public constructor(code: InventoryRepositoryErrorCode, message: string) {
    super(message);
    this.name = "InventoryRepositoryError";
    this.code = code;
  }
}

export interface InventoryRepositoryPort {
  commitSale(
    input: InventoryCommitSaleInput,
    now: Date,
  ): Promise<InventoryMutationRecord>;
  findExpiredReservations(
    now: Date,
    limit: number,
  ): Promise<readonly ExpiredReservationRecord[]>;
  manualAdjust(
    input: InventoryManualAdjustInput,
    now: Date,
  ): Promise<InventoryMutationRecord>;
  release(
    input: InventoryReleaseInput,
    now: Date,
  ): Promise<InventoryMutationRecord>;
  reserve(
    input: InventoryReserveInput,
    now: Date,
  ): Promise<InventoryMutationRecord>;
  setLowStockThreshold(
    input: InventorySetThresholdInput,
    now: Date,
  ): Promise<InventoryThresholdMutationRecord>;
  returnStock(
    input: InventoryReturnStockInput,
    now: Date,
  ): Promise<InventoryMutationRecord>;
}

type InventoryLeanRecord = Readonly<{
  _id: Types.ObjectId;
  onHand: number;
  reserved: number;
}>;

type ReservationLeanRecord = Readonly<{
  brandId: Types.ObjectId;
  committedReferenceId?: string | null;
  expiresAt: Date;
  inventoryItemId: Types.ObjectId;
  quantity: number;
  referenceId: string;
  referenceType: "checkout" | "order";
  reservationId: string;
  status: InventoryReservationStatus;
}>;

type MovementLeanRecord = Readonly<{
  actorAdminUserId?: Types.ObjectId | null;
  inventoryItemId: Types.ObjectId;
  lowStockThresholdAfter?: number | null;
  note?: string | null;
  onHandAfter: number;
  onHandDelta: number;
  referenceId?: string | null;
  reservedAfter: number;
  reservedDelta: number;
  type: InventoryMovementCreateInput["type"];
}>;

type InventoryThresholdLeanRecord = InventoryLeanRecord &
  Readonly<{ lowStockThreshold: number }>;

function mapInventory(item: InventoryLeanRecord): InventoryState {
  return {
    available: calculateAvailableStock(item),
    inventoryItemId: item._id.toString(),
    onHand: item.onHand,
    reserved: item.reserved,
  };
}

function mapReservation(
  reservation: ReservationLeanRecord,
): InventoryReservationRecord {
  return {
    brandId: reservation.brandId.toString(),
    expiresAt: reservation.expiresAt,
    inventoryItemId: reservation.inventoryItemId.toString(),
    quantity: reservation.quantity,
    referenceId: reservation.referenceId,
    referenceType: reservation.referenceType,
    reservationId: reservation.reservationId,
    status: reservation.status,
    ...(reservation.committedReferenceId === null ||
    reservation.committedReferenceId === undefined
      ? {}
      : { committedReferenceId: reservation.committedReferenceId }),
  };
}

function reservationMatches(
  existing: ReservationLeanRecord,
  input: InventoryReserveInput,
): boolean {
  return (
    existing.brandId.toString() === input.brandId &&
    existing.expiresAt.getTime() === input.expiresAt.getTime() &&
    existing.inventoryItemId.toString() === input.inventoryItemId &&
    existing.quantity === input.quantity &&
    existing.referenceId === input.referenceId &&
    existing.referenceType === input.referenceType
  );
}

export class InventoryRepository implements InventoryRepositoryPort {
  public async createItemWithOpeningBalance(
    input: InventoryItemWithOpeningBalanceInput,
  ): Promise<HydratedDocument<InventoryItem>> {
    const { note, sourceKey, ...itemInput } = input;
    const item = await InventoryItemModel.create(itemInput);

    await this.appendMovement({
      brandId: item.brandId,
      inventoryItemId: item._id,
      ...(note === undefined ? {} : { note }),
      onHandAfter: item.onHand,
      onHandDelta: item.onHand,
      referenceId: item.sku,
      referenceType: "purchase",
      reservedAfter: 0,
      reservedDelta: 0,
      sourceKey: `${sourceKey}:purchase`,
      type: "purchase",
    });

    if (item.reserved > 0) {
      await this.appendMovement({
        brandId: item.brandId,
        inventoryItemId: item._id,
        ...(note === undefined ? {} : { note }),
        onHandAfter: item.onHand,
        onHandDelta: 0,
        referenceId: item.sku,
        referenceType: "purchase",
        reservedAfter: item.reserved,
        reservedDelta: item.reserved,
        sourceKey: `${sourceKey}:reservation`,
        type: "reservation",
      });
    }

    return item;
  }

  public async appendMovement(
    input: InventoryMovementCreateInput,
  ): Promise<HydratedDocument<InventoryMovement>> {
    return InventoryMovementModel.create(input);
  }

  public async getAvailableBySku(
    brandId: Types.ObjectId,
    sku: string,
  ): Promise<number | null> {
    const item = await InventoryItemModel.findOne({ brandId, sku })
      .select({ onHand: 1, reserved: 1 })
      .lean()
      .exec();

    return item === null ? null : calculateAvailableStock(item);
  }

  public async reserve(
    input: InventoryReserveInput,
    now: Date,
  ): Promise<InventoryMutationRecord> {
    return this.withTransaction(async (session) => {
      const brandId = new Types.ObjectId(input.brandId);
      const inventoryItemId = new Types.ObjectId(input.inventoryItemId);
      const existing = await InventoryReservationModel.findOne({
        brandId,
        reservationId: input.reservationId,
      })
        .session(session)
        .lean<ReservationLeanRecord>()
        .exec();

      if (existing !== null) {
        if (!reservationMatches(existing, input)) {
          throw new InventoryRepositoryError(
            INVENTORY_REPOSITORY_ERROR_CODES.IDEMPOTENCY_CONFLICT,
            "Reservation identifier was already used with different details.",
          );
        }

        return {
          changed: false,
          inventory: mapInventory(
            await this.requireInventoryState(brandId, inventoryItemId, session),
          ),
          reservation: mapReservation(existing),
        };
      }

      const reservation = new InventoryReservationModel({
        brandId,
        expiresAt: input.expiresAt,
        inventoryItemId,
        quantity: input.quantity,
        referenceId: input.referenceId,
        referenceType: input.referenceType,
        reservationId: input.reservationId,
      });
      await reservation.save({ session });

      const item = await InventoryItemModel.findOneAndUpdate(
        {
          _id: inventoryItemId,
          brandId,
          deletedAt: null,
          $expr: mongoose.trusted({
            $gte: [
              { $subtract: ["$onHand", "$reserved"] },
              input.quantity,
            ],
          }),
        },
        { $inc: { reserved: input.quantity } },
        { new: true, session },
      )
        .select({ onHand: 1, reserved: 1 })
        .lean<InventoryLeanRecord>()
        .exec();

      if (item === null) {
        await this.requireInventoryExists(brandId, inventoryItemId, session);
        throw new InventoryRepositoryError(
          INVENTORY_REPOSITORY_ERROR_CODES.INSUFFICIENT_AVAILABLE,
          "Insufficient available stock for this reservation.",
        );
      }

      await this.saveMovement(
        {
          brandId,
          inventoryItemId,
          occurredAt: now,
          onHandAfter: item.onHand,
          onHandDelta: 0,
          referenceId: input.referenceId,
          referenceType: input.referenceType,
          reservedAfter: item.reserved,
          reservedDelta: input.quantity,
          sourceKey: `reservation:${input.reservationId}`,
          type: "reservation",
        },
        session,
      );

      return {
        changed: true,
        inventory: mapInventory(item),
        reservation: mapReservation(
          reservation.toObject<ReservationLeanRecord>(),
        ),
      };
    });
  }

  public async release(
    input: InventoryReleaseInput,
    now: Date,
  ): Promise<InventoryMutationRecord> {
    return this.withTransaction(async (session) => {
      const reservation = await this.requireReservation(input, session);
      const brandId = new Types.ObjectId(input.brandId);

      if (reservation.status === "released") {
        return {
          changed: false,
          inventory: mapInventory(
            await this.requireInventoryState(
              brandId,
              reservation.inventoryItemId,
              session,
            ),
          ),
          reservation: mapReservation(reservation),
        };
      }

      if (reservation.status === "committed") {
        throw new InventoryRepositoryError(
          INVENTORY_REPOSITORY_ERROR_CODES.RESERVATION_STATE_CONFLICT,
          "A committed reservation cannot be released.",
        );
      }

      const item = await InventoryItemModel.findOneAndUpdate(
        {
          _id: reservation.inventoryItemId,
          brandId,
          deletedAt: null,
          reserved: mongoose.trusted({ $gte: reservation.quantity }),
        },
        { $inc: { reserved: -reservation.quantity } },
        { new: true, session },
      )
        .select({ onHand: 1, reserved: 1 })
        .lean<InventoryLeanRecord>()
        .exec();

      if (item === null) {
        await this.requireInventoryExists(
          brandId,
          reservation.inventoryItemId,
          session,
        );
        throw new InventoryRepositoryError(
          INVENTORY_REPOSITORY_ERROR_CODES.INVALID_STOCK_STATE,
          "Reserved stock is lower than the reservation quantity.",
        );
      }

      const updatedReservation =
        await InventoryReservationModel.findOneAndUpdate(
          { brandId, reservationId: input.reservationId, status: "active" },
          { $set: { releasedAt: now, status: "released" } },
          { new: true, runValidators: true, session },
        )
          .lean<ReservationLeanRecord>()
          .exec();

      if (updatedReservation === null) {
        throw new InventoryRepositoryError(
          INVENTORY_REPOSITORY_ERROR_CODES.RESERVATION_STATE_CONFLICT,
          "Reservation state changed while it was being released.",
        );
      }

      await this.saveMovement(
        {
          brandId,
          inventoryItemId: reservation.inventoryItemId,
          occurredAt: now,
          onHandAfter: item.onHand,
          onHandDelta: 0,
          referenceId: reservation.referenceId,
          referenceType: reservation.referenceType,
          reservedAfter: item.reserved,
          reservedDelta: -reservation.quantity,
          sourceKey: `reservation-release:${input.reservationId}`,
          type: "reservation_released",
        },
        session,
      );

      return {
        changed: true,
        inventory: mapInventory(item),
        reservation: mapReservation(updatedReservation),
      };
    });
  }

  public async commitSale(
    input: InventoryCommitSaleInput,
    now: Date,
  ): Promise<InventoryMutationRecord> {
    return this.withTransaction(async (session) => {
      const reservation = await this.requireReservation(input, session);
      const brandId = new Types.ObjectId(input.brandId);

      if (reservation.status === "committed") {
        if (reservation.committedReferenceId !== input.orderId) {
          throw new InventoryRepositoryError(
            INVENTORY_REPOSITORY_ERROR_CODES.IDEMPOTENCY_CONFLICT,
            "Reservation was committed to a different order.",
          );
        }

        return {
          changed: false,
          inventory: mapInventory(
            await this.requireInventoryState(
              brandId,
              reservation.inventoryItemId,
              session,
            ),
          ),
          reservation: mapReservation(reservation),
        };
      }

      if (reservation.status !== "active") {
        throw new InventoryRepositoryError(
          INVENTORY_REPOSITORY_ERROR_CODES.RESERVATION_STATE_CONFLICT,
          "Only an active reservation can be committed.",
        );
      }

      if (reservation.expiresAt.getTime() <= now.getTime()) {
        throw new InventoryRepositoryError(
          INVENTORY_REPOSITORY_ERROR_CODES.RESERVATION_EXPIRED,
          "Expired reservations cannot be committed.",
        );
      }

      const item = await InventoryItemModel.findOneAndUpdate(
        {
          _id: reservation.inventoryItemId,
          brandId,
          deletedAt: null,
          onHand: mongoose.trusted({ $gte: reservation.quantity }),
          reserved: mongoose.trusted({ $gte: reservation.quantity }),
        },
        {
          $inc: {
            onHand: -reservation.quantity,
            reserved: -reservation.quantity,
          },
        },
        { new: true, session },
      )
        .select({ onHand: 1, reserved: 1 })
        .lean<InventoryLeanRecord>()
        .exec();

      if (item === null) {
        await this.requireInventoryExists(
          brandId,
          reservation.inventoryItemId,
          session,
        );
        throw new InventoryRepositoryError(
          INVENTORY_REPOSITORY_ERROR_CODES.INVALID_STOCK_STATE,
          "Inventory balances cannot satisfy the reserved sale.",
        );
      }

      const updatedReservation =
        await InventoryReservationModel.findOneAndUpdate(
          { brandId, reservationId: input.reservationId, status: "active" },
          {
            $set: {
              committedAt: now,
              committedReferenceId: input.orderId,
              status: "committed",
            },
          },
          { new: true, runValidators: true, session },
        )
          .lean<ReservationLeanRecord>()
          .exec();

      if (updatedReservation === null) {
        throw new InventoryRepositoryError(
          INVENTORY_REPOSITORY_ERROR_CODES.RESERVATION_STATE_CONFLICT,
          "Reservation state changed while the sale was being committed.",
        );
      }

      await this.saveMovement(
        {
          brandId,
          inventoryItemId: reservation.inventoryItemId,
          occurredAt: now,
          onHandAfter: item.onHand,
          onHandDelta: -reservation.quantity,
          referenceId: input.orderId,
          referenceType: "order",
          reservedAfter: item.reserved,
          reservedDelta: -reservation.quantity,
          sourceKey: `sale:${input.reservationId}`,
          type: "sale",
        },
        session,
      );

      return {
        changed: true,
        inventory: mapInventory(item),
        reservation: mapReservation(updatedReservation),
      };
    });
  }

  public async returnStock(
    input: InventoryReturnStockInput,
    now: Date,
  ): Promise<InventoryMutationRecord> {
    const sourceKey = `return:${input.operationId}`;

    return this.withTransaction(async (session) => {
      const brandId = new Types.ObjectId(input.brandId);
      const inventoryItemId = new Types.ObjectId(input.inventoryItemId);
      const existing = await InventoryMovementModel.findOne({
        brandId,
        sourceKey,
      })
        .session(session)
        .lean<MovementLeanRecord>()
        .exec();

      if (existing !== null) {
        this.requireMatchingMovement(existing, {
          inventoryItemId,
          onHandDelta: input.quantity,
          referenceId: input.orderId,
          reservedDelta: 0,
          type: "return",
        });
        return {
          changed: false,
          inventory: mapInventory(
            await this.requireInventoryState(
              brandId,
              inventoryItemId,
              session,
            ),
          ),
        };
      }

      const item = await InventoryItemModel.findOneAndUpdate(
        {
          _id: inventoryItemId,
          brandId,
          deletedAt: null,
          onHand: mongoose.trusted({
            $lte: Number.MAX_SAFE_INTEGER - input.quantity,
          }),
        },
        { $inc: { onHand: input.quantity } },
        { new: true, session },
      )
        .select({ onHand: 1, reserved: 1 })
        .lean<InventoryLeanRecord>()
        .exec();

      if (item === null) {
        await this.requireInventoryExists(brandId, inventoryItemId, session);
        throw new InventoryRepositoryError(
          INVENTORY_REPOSITORY_ERROR_CODES.INVALID_STOCK_STATE,
          "Returned stock would exceed the safe inventory range.",
        );
      }

      await this.saveMovement(
        {
          brandId,
          inventoryItemId,
          occurredAt: now,
          onHandAfter: item.onHand,
          onHandDelta: input.quantity,
          referenceId: input.orderId,
          referenceType: "order",
          reservedAfter: item.reserved,
          reservedDelta: 0,
          sourceKey,
          type: "return",
        },
        session,
      );

      return { changed: true, inventory: mapInventory(item) };
    });
  }

  public async manualAdjust(
    input: InventoryManualAdjustInput,
    now: Date,
  ): Promise<InventoryMutationRecord> {
    const sourceKey = `manual-adjustment:${input.operationId}`;

    return this.withTransaction(async (session) => {
      const brandId = new Types.ObjectId(input.brandId);
      const inventoryItemId = new Types.ObjectId(input.inventoryItemId);
      const existing = await InventoryMovementModel.findOne({
        brandId,
        sourceKey,
      })
        .session(session)
        .lean<MovementLeanRecord>()
        .exec();

      if (existing !== null) {
        this.requireMatchingMovement(existing, {
          actorAdminUserId: input.actorAdminUserId ?? null,
          inventoryItemId,
          note: input.note,
          onHandDelta: input.delta,
          reservedDelta: 0,
          type: "manual_adjustment",
        });
        return {
          changed: false,
          inventory: mapInventory(
            await this.requireInventoryState(
              brandId,
              inventoryItemId,
              session,
            ),
          ),
        };
      }

      const item = await InventoryItemModel.findOneAndUpdate(
        {
          _id: inventoryItemId,
          brandId,
          deletedAt: null,
          $expr: mongoose.trusted({
            $and: [
              { $gte: [{ $add: ["$onHand", input.delta] }, "$reserved"] },
              {
                $lte: [
                  { $add: ["$onHand", input.delta] },
                  Number.MAX_SAFE_INTEGER,
                ],
              },
            ],
          }),
        },
        { $inc: { onHand: input.delta } },
        { new: true, session },
      )
        .select({ onHand: 1, reserved: 1 })
        .lean<InventoryLeanRecord>()
        .exec();

      if (item === null) {
        await this.requireInventoryExists(brandId, inventoryItemId, session);
        throw new InventoryRepositoryError(
          INVENTORY_REPOSITORY_ERROR_CODES.INVALID_STOCK_STATE,
          "Manual adjustment would make on-hand stock lower than reserved stock.",
        );
      }

      await this.saveMovement(
        {
          ...(input.actorAdminUserId === undefined
            ? {}
            : { actorAdminUserId: new Types.ObjectId(input.actorAdminUserId) }),
          brandId,
          inventoryItemId,
          note: input.note,
          occurredAt: now,
          onHandAfter: item.onHand,
          onHandDelta: input.delta,
          referenceId: input.operationId,
          referenceType: "manual",
          reservedAfter: item.reserved,
          reservedDelta: 0,
          sourceKey,
          type: "manual_adjustment",
        },
        session,
      );

      return { changed: true, inventory: mapInventory(item) };
    });
  }

  public async setLowStockThreshold(
    input: InventorySetThresholdInput,
    now: Date,
  ): Promise<InventoryThresholdMutationRecord> {
    const sourceKey = `threshold-change:${input.operationId}`;

    return this.withTransaction(async (session) => {
      const brandId = new Types.ObjectId(input.brandId);
      const inventoryItemId = new Types.ObjectId(input.inventoryItemId);
      const existing = await InventoryMovementModel.findOne({
        brandId,
        sourceKey,
      })
        .session(session)
        .lean<MovementLeanRecord>()
        .exec();

      if (existing !== null) {
        this.requireMatchingMovement(existing, {
          actorAdminUserId: input.actorAdminUserId,
          inventoryItemId,
          lowStockThresholdAfter: input.lowStockThreshold,
          note: input.reason,
          onHandDelta: 0,
          reservedDelta: 0,
          type: "threshold_change",
        });
        const item = await this.requireInventoryThresholdState(
          brandId,
          inventoryItemId,
          session,
        );
        return {
          changed: false,
          inventory: mapInventory(item),
          lowStockThreshold: item.lowStockThreshold,
        };
      }

      const item = await InventoryItemModel.findOneAndUpdate(
        { _id: inventoryItemId, brandId, deletedAt: null },
        { $set: { lowStockThreshold: input.lowStockThreshold } },
        { new: true, runValidators: true, session },
      )
        .select({ lowStockThreshold: 1, onHand: 1, reserved: 1 })
        .lean<InventoryThresholdLeanRecord>()
        .exec();

      if (item === null) {
        await this.requireInventoryExists(brandId, inventoryItemId, session);
        throw new InventoryRepositoryError(
          INVENTORY_REPOSITORY_ERROR_CODES.INVALID_STOCK_STATE,
          "Low-stock threshold could not be changed.",
        );
      }

      await this.saveMovement(
        {
          actorAdminUserId: new Types.ObjectId(input.actorAdminUserId),
          brandId,
          inventoryItemId,
          lowStockThresholdAfter: item.lowStockThreshold,
          note: input.reason,
          occurredAt: now,
          onHandAfter: item.onHand,
          onHandDelta: 0,
          referenceId: input.operationId,
          referenceType: "manual",
          reservedAfter: item.reserved,
          reservedDelta: 0,
          sourceKey,
          type: "threshold_change",
        },
        session,
      );

      return {
        changed: true,
        inventory: mapInventory(item),
        lowStockThreshold: item.lowStockThreshold,
      };
    });
  }

  public async findExpiredReservations(
    now: Date,
    limit: number,
  ): Promise<readonly ExpiredReservationRecord[]> {
    const reservations = await InventoryReservationModel.find({
      expiresAt: mongoose.trusted({ $lte: now }),
      status: "active",
    })
      .select({ brandId: 1, reservationId: 1 })
      .sort({ expiresAt: 1, _id: 1 })
      .limit(limit)
      .lean<Array<{ brandId: Types.ObjectId; reservationId: string }>>()
      .exec();

    return reservations.map((reservation) => ({
      brandId: reservation.brandId.toString(),
      reservationId: reservation.reservationId,
    }));
  }

  private async withTransaction<T>(
    operation: (session: ClientSession) => Promise<T>,
  ): Promise<T> {
    const session = await mongoose.startSession();

    try {
      let result: T | undefined;

      await session.withTransaction(
        async () => {
          result = await operation(session);
        },
        {
          readConcern: { level: "snapshot" },
          writeConcern: { w: "majority" },
        },
      );

      if (result === undefined) {
        throw new Error("Inventory transaction completed without a result.");
      }

      return result;
    } finally {
      await session.endSession();
    }
  }

  private async requireReservation(
    input: InventoryReleaseInput,
    session: ClientSession,
  ): Promise<ReservationLeanRecord> {
    const reservation = await InventoryReservationModel.findOne({
      brandId: new Types.ObjectId(input.brandId),
      reservationId: input.reservationId,
    })
      .session(session)
      .lean<ReservationLeanRecord>()
      .exec();

    if (reservation === null) {
      throw new InventoryRepositoryError(
        INVENTORY_REPOSITORY_ERROR_CODES.RESERVATION_NOT_FOUND,
        "Inventory reservation was not found.",
      );
    }

    return reservation;
  }

  private async requireInventoryExists(
    brandId: Types.ObjectId,
    inventoryItemId: Types.ObjectId,
    session: ClientSession,
  ): Promise<void> {
    const exists = await InventoryItemModel.exists({
      _id: inventoryItemId,
      brandId,
      deletedAt: null,
    }).session(session);

    if (exists === null) {
      throw new InventoryRepositoryError(
        INVENTORY_REPOSITORY_ERROR_CODES.INVENTORY_NOT_FOUND,
        "Inventory item was not found.",
      );
    }
  }

  private async requireInventoryState(
    brandId: Types.ObjectId,
    inventoryItemId: Types.ObjectId,
    session: ClientSession,
  ): Promise<InventoryLeanRecord> {
    const item = await InventoryItemModel.findOne({
      _id: inventoryItemId,
      brandId,
      deletedAt: null,
    })
      .select({ onHand: 1, reserved: 1 })
      .session(session)
      .lean<InventoryLeanRecord>()
      .exec();

    if (item === null) {
      throw new InventoryRepositoryError(
        INVENTORY_REPOSITORY_ERROR_CODES.INVENTORY_NOT_FOUND,
        "Inventory item was not found.",
      );
    }

    return item;
  }

  private async saveMovement(
    input: InventoryMovementCreateInput,
    session: ClientSession,
  ): Promise<void> {
    const movement = new InventoryMovementModel(input);
    await movement.save({ session });
  }

  private async requireInventoryThresholdState(
    brandId: Types.ObjectId,
    inventoryItemId: Types.ObjectId,
    session: ClientSession,
  ): Promise<InventoryThresholdLeanRecord> {
    const item = await InventoryItemModel.findOne({
      _id: inventoryItemId,
      brandId,
      deletedAt: null,
    })
      .select({ lowStockThreshold: 1, onHand: 1, reserved: 1 })
      .session(session)
      .lean<InventoryThresholdLeanRecord>()
      .exec();

    if (item === null) {
      throw new InventoryRepositoryError(
        INVENTORY_REPOSITORY_ERROR_CODES.INVENTORY_NOT_FOUND,
        "Inventory item was not found.",
      );
    }

    return item;
  }

  private requireMatchingMovement(
    movement: MovementLeanRecord,
    expected: Readonly<{
      actorAdminUserId?: string | null;
      inventoryItemId: Types.ObjectId;
      lowStockThresholdAfter?: number;
      note?: string;
      onHandDelta: number;
      referenceId?: string;
      reservedDelta: number;
      type: InventoryMovementCreateInput["type"];
    }>,
  ): void {
    if (
      movement.inventoryItemId.toString() !==
        expected.inventoryItemId.toString() ||
      movement.onHandDelta !== expected.onHandDelta ||
      movement.reservedDelta !== expected.reservedDelta ||
      movement.type !== expected.type ||
      (expected.lowStockThresholdAfter !== undefined &&
        movement.lowStockThresholdAfter !== expected.lowStockThresholdAfter) ||
      (expected.actorAdminUserId !== undefined &&
        (movement.actorAdminUserId?.toString() ?? null) !==
          expected.actorAdminUserId) ||
      (expected.note !== undefined && movement.note !== expected.note) ||
      (expected.referenceId !== undefined &&
        movement.referenceId !== expected.referenceId)
    ) {
      throw new InventoryRepositoryError(
        INVENTORY_REPOSITORY_ERROR_CODES.IDEMPOTENCY_CONFLICT,
        "Operation identifier was already used with different details.",
      );
    }
  }
}
