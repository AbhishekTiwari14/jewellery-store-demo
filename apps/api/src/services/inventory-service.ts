import {
  ERROR_CODES,
  inventoryCommitSaleInputSchema,
  inventoryManualAdjustInputSchema,
  inventoryReleaseInputSchema,
  inventoryReserveInputSchema,
  inventoryReturnStockInputSchema,
  inventorySetThresholdInputSchema,
  releaseExpiredReservationsBodySchema,
  releaseExpiredReservationsResultSchema,
  type InventoryCommitSaleInput,
  type InventoryManualAdjustInput,
  type InventoryReleaseInput,
  type InventoryReserveInput,
  type InventoryReturnStockInput,
  type InventorySetThresholdInput,
  type ReleaseExpiredReservationsResult,
} from "@jewellery/contracts";

import { AppError } from "../errors/app-error.js";
import {
  INVENTORY_REPOSITORY_ERROR_CODES,
  InventoryRepository,
  InventoryRepositoryError,
  type InventoryMutationRecord,
  type InventoryRepositoryPort,
  type InventoryThresholdMutationRecord,
} from "../repositories/inventory-repository.js";

export interface InventoryServicePort {
  commitSale(input: InventoryCommitSaleInput): Promise<InventoryMutationRecord>;
  manualAdjust(
    input: InventoryManualAdjustInput,
  ): Promise<InventoryMutationRecord>;
  release(input: InventoryReleaseInput): Promise<InventoryMutationRecord>;
  releaseExpiredReservations(
    limit: number,
  ): Promise<ReleaseExpiredReservationsResult>;
  reserve(input: InventoryReserveInput): Promise<InventoryMutationRecord>;
  setLowStockThreshold(
    input: InventorySetThresholdInput,
  ): Promise<InventoryThresholdMutationRecord>;
  returnStock(
    input: InventoryReturnStockInput,
  ): Promise<InventoryMutationRecord>;
}

export class InventoryService implements InventoryServicePort {
  private readonly now: () => Date;
  private readonly repository: InventoryRepositoryPort;

  public constructor(
    repository: InventoryRepositoryPort = new InventoryRepository(),
    options: Readonly<{ now?: () => Date }> = {},
  ) {
    this.repository = repository;
    this.now = options.now ?? (() => new Date());
  }

  public async reserve(
    input: InventoryReserveInput,
  ): Promise<InventoryMutationRecord> {
    const parsed = inventoryReserveInputSchema.parse(input);
    const now = this.now();

    if (parsed.expiresAt.getTime() <= now.getTime()) {
      throw new AppError({
        code: ERROR_CODES.BAD_REQUEST,
        message: "Inventory reservation expiry must be in the future.",
        statusCode: 400,
      });
    }

    return this.execute(() => this.repository.reserve(parsed, now));
  }

  public async release(
    input: InventoryReleaseInput,
  ): Promise<InventoryMutationRecord> {
    const parsed = inventoryReleaseInputSchema.parse(input);
    return this.execute(() => this.repository.release(parsed, this.now()));
  }

  public async commitSale(
    input: InventoryCommitSaleInput,
  ): Promise<InventoryMutationRecord> {
    const parsed = inventoryCommitSaleInputSchema.parse(input);
    return this.execute(() => this.repository.commitSale(parsed, this.now()));
  }

  public async returnStock(
    input: InventoryReturnStockInput,
  ): Promise<InventoryMutationRecord> {
    const parsed = inventoryReturnStockInputSchema.parse(input);
    return this.execute(() => this.repository.returnStock(parsed, this.now()));
  }

  public async manualAdjust(
    input: InventoryManualAdjustInput,
  ): Promise<InventoryMutationRecord> {
    const parsed = inventoryManualAdjustInputSchema.parse(input);
    return this.execute(() => this.repository.manualAdjust(parsed, this.now()));
  }

  public async setLowStockThreshold(
    input: InventorySetThresholdInput,
  ): Promise<InventoryThresholdMutationRecord> {
    const parsed = inventorySetThresholdInputSchema.parse(input);
    return this.execute(() =>
      this.repository.setLowStockThreshold(parsed, this.now()),
    );
  }

  public async releaseExpiredReservations(
    limit: number,
  ): Promise<ReleaseExpiredReservationsResult> {
    const parsed = releaseExpiredReservationsBodySchema.parse({ limit });
    const now = this.now();
    const expired = await this.repository.findExpiredReservations(
      now,
      parsed.limit,
    );
    let alreadyProcessedCount = 0;
    let releasedCount = 0;

    for (const reservation of expired) {
      const result = await this.release(reservation);

      if (result.changed) releasedCount += 1;
      else alreadyProcessedCount += 1;
    }

    return releaseExpiredReservationsResultSchema.parse({
      alreadyProcessedCount,
      releasedCount,
      scannedCount: expired.length,
    });
  }

  private async execute<TResult>(
    operation: () => Promise<TResult>,
  ): Promise<TResult> {
    try {
      return await operation();
    } catch (error: unknown) {
      if (!(error instanceof InventoryRepositoryError)) throw error;

      if (
        error.code === INVENTORY_REPOSITORY_ERROR_CODES.INVENTORY_NOT_FOUND ||
        error.code === INVENTORY_REPOSITORY_ERROR_CODES.RESERVATION_NOT_FOUND
      ) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          message: error.message,
          statusCode: 404,
        });
      }

      throw new AppError({
        code: ERROR_CODES.CONFLICT,
        message: error.message,
        statusCode: 409,
      });
    }
  }
}
