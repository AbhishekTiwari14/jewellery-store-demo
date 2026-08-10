import {
  ERROR_CODES,
  adminInventoryItemSchema,
  adminInventoryListSchema,
  adminInventoryMovementListSchema,
  adminInventoryMutationResultSchema,
  type AdminInventoryAdjustmentBody,
  type AdminInventoryExportQuery,
  type AdminInventoryItem,
  type AdminInventoryList,
  type AdminInventoryListQuery,
  type AdminInventoryMovementList,
  type AdminInventoryMovementListQuery,
  type AdminInventoryMutationResult,
  type AdminInventoryThresholdBody,
} from "@jewellery/contracts";

import { AppError } from "../errors/app-error.js";
import {
  AdminInventoryRepository,
  type AdminInventoryItemRecord,
  type AdminInventoryRepositoryPort,
} from "../repositories/admin-inventory-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import { InventoryService, type InventoryServicePort } from "./inventory-service.js";

export type AdminInventoryCsvExport = Readonly<{
  content: string;
  filename: string;
}>;

export interface AdminInventoryServicePort {
  adjustStock(principal: AdminAuthenticatedPrincipal, inventoryItemId: string, input: AdminInventoryAdjustmentBody): Promise<AdminInventoryMutationResult>;
  exportCsv(principal: AdminAuthenticatedPrincipal, query: AdminInventoryExportQuery): Promise<AdminInventoryCsvExport>;
  getItem(principal: AdminAuthenticatedPrincipal, inventoryItemId: string): Promise<AdminInventoryItem>;
  listItems(principal: AdminAuthenticatedPrincipal, query: AdminInventoryListQuery): Promise<AdminInventoryList>;
  listMovements(principal: AdminAuthenticatedPrincipal, inventoryItemId: string, query: AdminInventoryMovementListQuery): Promise<AdminInventoryMovementList>;
  setLowStockThreshold(principal: AdminAuthenticatedPrincipal, inventoryItemId: string, input: AdminInventoryThresholdBody): Promise<AdminInventoryMutationResult>;
}

type Dependencies = Readonly<{
  inventoryService?: InventoryServicePort;
  now?: () => Date;
  repository?: AdminInventoryRepositoryPort;
}>;

const CSV_EXPORT_LIMIT = 10_000;

function csvCell(value: string | number): string {
  let text = String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function itemView(item: AdminInventoryItemRecord): AdminInventoryItem {
  return adminInventoryItemSchema.parse({
    ...item,
    updatedAt: item.updatedAt.toISOString(),
  });
}

export class AdminInventoryService implements AdminInventoryServicePort {
  private readonly inventoryService: InventoryServicePort;
  private readonly now: () => Date;
  private readonly repository: AdminInventoryRepositoryPort;

  public constructor(dependencies: Dependencies = {}) {
    this.inventoryService = dependencies.inventoryService ?? new InventoryService();
    this.now = dependencies.now ?? (() => new Date());
    this.repository = dependencies.repository ?? new AdminInventoryRepository();
  }

  public async listItems(
    principal: AdminAuthenticatedPrincipal,
    query: AdminInventoryListQuery,
  ): Promise<AdminInventoryList> {
    const result = await this.repository.listItems(principal.brandId, query);
    return adminInventoryListSchema.parse({
      items: result.items.map(itemView),
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        totalItems: result.totalItems,
        totalPages:
          result.totalItems === 0
            ? 0
            : Math.ceil(result.totalItems / query.pageSize),
      },
    });
  }

  public async getItem(
    principal: AdminAuthenticatedPrincipal,
    inventoryItemId: string,
  ): Promise<AdminInventoryItem> {
    return itemView(await this.requireItem(principal.brandId, inventoryItemId));
  }

  public async listMovements(
    principal: AdminAuthenticatedPrincipal,
    inventoryItemId: string,
    query: AdminInventoryMovementListQuery,
  ): Promise<AdminInventoryMovementList> {
    await this.requireItem(principal.brandId, inventoryItemId);
    const result = await this.repository.listMovements(
      principal.brandId,
      inventoryItemId,
      query,
    );
    return adminInventoryMovementListSchema.parse({
      items: result.items.map((movement) => ({
        ...movement,
        occurredAt: movement.occurredAt.toISOString(),
      })),
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        totalItems: result.totalItems,
        totalPages:
          result.totalItems === 0
            ? 0
            : Math.ceil(result.totalItems / query.pageSize),
      },
    });
  }

  public async adjustStock(
    principal: AdminAuthenticatedPrincipal,
    inventoryItemId: string,
    input: AdminInventoryAdjustmentBody,
  ): Promise<AdminInventoryMutationResult> {
    await this.requireItem(principal.brandId, inventoryItemId);
    const mutation = await this.inventoryService.manualAdjust({
      actorAdminUserId: principal.user.id,
      brandId: principal.brandId,
      delta: input.delta,
      inventoryItemId,
      note: input.reason,
      operationId: input.operationId,
    });
    return adminInventoryMutationResultSchema.parse({
      changed: mutation.changed,
      item: itemView(await this.requireItem(principal.brandId, inventoryItemId)),
    });
  }

  public async setLowStockThreshold(
    principal: AdminAuthenticatedPrincipal,
    inventoryItemId: string,
    input: AdminInventoryThresholdBody,
  ): Promise<AdminInventoryMutationResult> {
    await this.requireItem(principal.brandId, inventoryItemId);
    const mutation = await this.inventoryService.setLowStockThreshold({
      actorAdminUserId: principal.user.id,
      brandId: principal.brandId,
      inventoryItemId,
      lowStockThreshold: input.lowStockThreshold,
      operationId: input.operationId,
      reason: input.reason,
    });
    return adminInventoryMutationResultSchema.parse({
      changed: mutation.changed,
      item: itemView(await this.requireItem(principal.brandId, inventoryItemId)),
    });
  }

  public async exportCsv(
    principal: AdminAuthenticatedPrincipal,
    query: AdminInventoryExportQuery,
  ): Promise<AdminInventoryCsvExport> {
    const items = await this.repository.listItemsForExport(
      principal.brandId,
      query,
      CSV_EXPORT_LIMIT + 1,
    );
    if (items.length > CSV_EXPORT_LIMIT) {
      throw new AppError({
        code: ERROR_CODES.BAD_REQUEST,
        message: "Inventory export exceeds 10,000 rows. Narrow the filters and try again.",
        statusCode: 400,
      });
    }
    const header = [
      "SKU",
      "Product",
      "Variant",
      "On hand",
      "Reserved",
      "Available",
      "Low-stock threshold",
      "Stock status",
      "Updated at",
    ];
    const rows = items.map((item) => [
      item.sku,
      item.productName ?? "",
      item.variantTitle ?? "",
      item.onHand,
      item.reserved,
      item.available,
      item.lowStockThreshold,
      item.stockStatus,
      item.updatedAt.toISOString(),
    ]);
    return {
      content: [header, ...rows]
        .map((row) => row.map(csvCell).join(","))
        .join("\r\n"),
      filename: `inventory-${this.now().toISOString().slice(0, 10)}.csv`,
    };
  }

  private async requireItem(brandId: string, inventoryItemId: string) {
    const item = await this.repository.findItem(brandId, inventoryItemId);
    if (item !== null) return item;
    throw new AppError({
      code: ERROR_CODES.NOT_FOUND,
      message: "Inventory item was not found.",
      statusCode: 404,
    });
  }
}
