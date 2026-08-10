import {
  ERROR_CODES,
  adminOrderDetailSchema,
  adminOrderListSchema,
  adminOrderMutationResultSchema,
  type AdminOrderDemoActionBody,
  type AdminOrderDetail,
  type AdminOrderExportQuery,
  type AdminOrderFulfilmentBody,
  type AdminOrderList,
  type AdminOrderListQuery,
  type AdminOrderMutationResult,
  type AdminOrderNoteBody,
  type AdminOrderStatusBody,
  type AdminOrderEventType,
  type FulfilmentStatus,
  type OrderStatus,
} from "@jewellery/contracts";

import { AppError } from "../errors/app-error.js";
import {
  AdminOrderRepository,
  type AdminOrderActor,
  type AdminOrderRecord,
  type AdminOrderRepositoryPort,
} from "../repositories/admin-order-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import { InventoryService, type InventoryServicePort } from "./inventory-service.js";

export const ADMIN_ORDER_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  cancelled: ["refunded"], confirmed: ["cancelled", "return_requested", "refunded"],
  draft: ["cancelled"], payment_pending: ["cancelled"], refunded: [],
  return_requested: ["returned"], returned: ["refunded"],
};
export const ADMIN_FULFILMENT_TRANSITIONS: Readonly<Record<FulfilmentStatus, readonly FulfilmentStatus[]>> = {
  delivered: ["returned"], packed: ["shipped"], processing: ["packed"],
  returned: [], shipped: ["delivered"], unfulfilled: ["processing"],
};

export type AdminOrderCsvExport = Readonly<{ content: string; filename: string }>;
export interface AdminOrderServicePort {
  addNote(principal: AdminAuthenticatedPrincipal, orderId: string, input: AdminOrderNoteBody): Promise<AdminOrderMutationResult>;
  cancel(principal: AdminAuthenticatedPrincipal, orderId: string, input: AdminOrderDemoActionBody): Promise<AdminOrderMutationResult>;
  exportCsv(principal: AdminAuthenticatedPrincipal, query: AdminOrderExportQuery): Promise<AdminOrderCsvExport>;
  getOrder(principal: AdminAuthenticatedPrincipal, orderId: string): Promise<AdminOrderDetail>;
  listOrders(principal: AdminAuthenticatedPrincipal, query: AdminOrderListQuery): Promise<AdminOrderList>;
  refund(principal: AdminAuthenticatedPrincipal, orderId: string, input: AdminOrderDemoActionBody): Promise<AdminOrderMutationResult>;
  transitionFulfilment(principal: AdminAuthenticatedPrincipal, orderId: string, input: AdminOrderFulfilmentBody): Promise<AdminOrderMutationResult>;
  transitionOrder(principal: AdminAuthenticatedPrincipal, orderId: string, input: AdminOrderStatusBody): Promise<AdminOrderMutationResult>;
}

type Dependencies = Readonly<{
  inventoryService?: InventoryServicePort;
  now?: () => Date;
  repository?: AdminOrderRepositoryPort;
}>;
const EXPORT_LIMIT = 10_000;

function actor(principal: AdminAuthenticatedPrincipal): AdminOrderActor {
  return { adminUserId: principal.user.id, email: principal.user.email, name: principal.user.name };
}
function csvCell(value: string | number): string {
  let text = String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export class AdminOrderService implements AdminOrderServicePort {
  private readonly demoMode: boolean;
  private readonly inventoryService: InventoryServicePort;
  private readonly now: () => Date;
  private readonly repository: AdminOrderRepositoryPort;

  public constructor(demoMode: boolean, dependencies: Dependencies = {}) {
    this.demoMode = demoMode;
    this.inventoryService = dependencies.inventoryService ?? new InventoryService();
    this.now = dependencies.now ?? (() => new Date());
    this.repository = dependencies.repository ?? new AdminOrderRepository();
  }

  public async listOrders(principal: AdminAuthenticatedPrincipal, query: AdminOrderListQuery) {
    const result = await this.repository.listOrders(principal.brandId, query);
    return adminOrderListSchema.parse({
      items: result.items.map((order) => this.summary(order)),
      pagination: { page: query.page, pageSize: query.pageSize, totalItems: result.totalItems,
        totalPages: result.totalItems === 0 ? 0 : Math.ceil(result.totalItems / query.pageSize) },
    });
  }

  public async getOrder(principal: AdminAuthenticatedPrincipal, orderId: string) {
    return this.detail(principal.brandId, await this.requireOrder(principal.brandId, orderId));
  }

  public async addNote(principal: AdminAuthenticatedPrincipal, orderId: string, input: AdminOrderNoteBody) {
    await this.requireOrder(principal.brandId, orderId);
    const changed = await this.appendIdempotent(principal, orderId, {
      eventType: "internal_note", message: input.note, operationId: input.operationId,
    });
    return this.mutation(principal, orderId, changed);
  }

  public async transitionFulfilment(principal: AdminAuthenticatedPrincipal, orderId: string, input: AdminOrderFulfilmentBody) {
    const order = await this.requireOrder(principal.brandId, orderId);
    if (!ADMIN_FULFILMENT_TRANSITIONS[order.fulfilmentStatus].includes(input.status)) {
      throw this.conflict(`Fulfilment cannot move from ${order.fulfilmentStatus} to ${input.status}.`);
    }
    if (order.status !== "confirmed" && !(order.status === "return_requested" && input.status === "returned")) {
      throw this.conflict("This order state does not permit the requested fulfilment change.");
    }
    if (input.status === "returned" && order.status !== "return_requested") {
      throw this.conflict("A delivered order must be marked return requested before it can be returned.");
    }
    const existing = await this.existingOperation(principal.brandId, orderId, input.operationId, "fulfilment_status_changed", input.reason, input.status);
    if (existing) return this.mutation(principal, orderId, false);
    const changed = await this.repository.transitionFulfilment({
      actor: actor(principal), brandId: principal.brandId, eventType: "fulfilment_status_changed",
      from: order.fulfilmentStatus, fromStatus: order.fulfilmentStatus, message: input.reason,
      occurredAt: this.now(), operationId: input.operationId, orderId, to: input.status, toStatus: input.status,
    });
    if (!changed) throw this.conflict("The order changed while this request was being processed.");
    return this.mutation(principal, orderId, true);
  }

  public async transitionOrder(principal: AdminAuthenticatedPrincipal, orderId: string, input: AdminOrderStatusBody) {
    if (input.status === "cancelled" || input.status === "refunded") {
      throw this.badRequest("Use the dedicated demo cancellation or refund action.");
    }
    const order = await this.requireOrder(principal.brandId, orderId);
    if (order.status === "returned" && input.status === "returned") {
      if (await this.existingOperation(principal.brandId, orderId, input.operationId, "order_status_changed", input.reason, "returned")) {
        await this.restoreInventory(principal.brandId, order);
        return this.mutation(principal, orderId, false);
      }
    }
    if (!ADMIN_ORDER_TRANSITIONS[order.status].includes(input.status)) {
      throw this.conflict(`Order cannot move from ${order.status} to ${input.status}.`);
    }
    if (input.status === "return_requested" && order.fulfilmentStatus !== "delivered") {
      throw this.conflict("Only a delivered order can enter the return flow.");
    }
    if (input.status === "returned" && order.fulfilmentStatus !== "returned") {
      throw this.conflict("Fulfilment must be returned before the order is marked returned.");
    }
    const changed = await this.transitionOrderRecord(principal, order, input.status, input.operationId, input.reason, "order_status_changed");
    if (input.status === "returned") await this.restoreInventory(principal.brandId, order);
    return this.mutation(principal, orderId, changed);
  }

  public async cancel(principal: AdminAuthenticatedPrincipal, orderId: string, input: AdminOrderDemoActionBody) {
    this.requireDemoMode();
    const order = await this.requireOrder(principal.brandId, orderId);
    if (order.status === "cancelled") {
      const existing = await this.existingOperation(principal.brandId, orderId, input.operationId, "demo_cancelled", input.reason, "cancelled", true);
      if (existing && (order.paymentStatus === "paid" || order.paymentStatus === "partially_refunded")) {
        await this.restoreInventory(principal.brandId, order);
      }
      return this.mutation(principal, orderId, false);
    }
    if (!ADMIN_ORDER_TRANSITIONS[order.status].includes("cancelled")) throw this.conflict("This order can no longer be cancelled.");
    if (["shipped", "delivered", "returned"].includes(order.fulfilmentStatus)) {
      throw this.conflict("Shipped or delivered orders must use the return flow.");
    }
    if (order.status === "payment_pending") {
      await this.releaseReservations(principal.brandId, order);
    }
    const changed = await this.transitionOrderRecord(principal, order, "cancelled", input.operationId, input.reason, "demo_cancelled");
    if (order.paymentStatus === "paid" || order.paymentStatus === "partially_refunded") {
      await this.restoreInventory(principal.brandId, order);
    }
    return this.mutation(principal, orderId, changed);
  }

  public async refund(principal: AdminAuthenticatedPrincipal, orderId: string, input: AdminOrderDemoActionBody) {
    this.requireDemoMode();
    const order = await this.requireOrder(principal.brandId, orderId);
    if (order.status === "refunded") {
      const existing = await this.existingOperation(principal.brandId, orderId, input.operationId, "demo_refunded", input.reason, "refunded", true);
      if (existing) await this.restoreInventory(principal.brandId, order);
      return this.mutation(principal, orderId, false);
    }
    if (!ADMIN_ORDER_TRANSITIONS[order.status].includes("refunded")) throw this.conflict("This order cannot be refunded from its current state.");
    if (order.paymentStatus !== "paid" && order.paymentStatus !== "partially_refunded") {
      throw this.conflict("Only a paid order can be refunded.");
    }
    if (["shipped", "delivered"].includes(order.fulfilmentStatus) && order.status !== "returned") {
      throw this.conflict("Delivered stock can only be refunded after the return flow is complete.");
    }
    const changed = await this.transitionOrderRecord(principal, order, "refunded", input.operationId, input.reason, "demo_refunded", "refunded");
    await this.restoreInventory(principal.brandId, order);
    return this.mutation(principal, orderId, changed);
  }

  public async exportCsv(principal: AdminAuthenticatedPrincipal, query: AdminOrderExportQuery) {
    const orders = await this.repository.listOrdersForExport(principal.brandId, query, EXPORT_LIMIT + 1);
    if (orders.length > EXPORT_LIMIT) throw this.badRequest("Order export exceeds 10,000 rows. Narrow the filters and try again.");
    const rows: ReadonlyArray<ReadonlyArray<string | number>> = [
      ["Order number", "Created at", "Customer", "Email", "Order status", "Payment status", "Fulfilment status", "Items", "Total (paise)"],
      ...orders.map((order) => [order.orderNumber, order.createdAt.toISOString(), order.customerSnapshot.name,
        order.customerSnapshot.email, order.status, order.paymentStatus, order.fulfilmentStatus,
        order.items.reduce((total, item) => total + item.quantity, 0), order.totalPaise]),
    ];
    return { content: rows.map((row) => row.map(csvCell).join(",")).join("\r\n"), filename: `orders-${this.now().toISOString().slice(0, 10)}.csv` };
  }

  private summary(order: AdminOrderRecord) {
    return { createdAt: order.createdAt.toISOString(), customerEmail: order.customerSnapshot.email,
      customerName: order.customerSnapshot.name, fulfilmentStatus: order.fulfilmentStatus,
      itemCount: order.items.reduce((total, item) => total + item.quantity, 0), orderId: order._id.toString(),
      orderNumber: order.orderNumber, orderStatus: order.status, paymentStatus: order.paymentStatus, totalPaise: order.totalPaise };
  }

  private async detail(brandId: string, order: AdminOrderRecord): Promise<AdminOrderDetail> {
    const events = await this.repository.listEvents(brandId, order._id.toString());
    const timeline = [
      { actorEmail: null, actorName: null, eventId: `created_${order._id.toString()}`, eventType: "order_created" as const,
        fromStatus: null, message: "Order created", occurredAt: order.createdAt.toISOString(), toStatus: order.status },
      ...(order.placedAt === null || order.placedAt === undefined ? [] : [{ actorEmail: null, actorName: null,
        eventId: `payment_${order._id.toString()}`, eventType: "payment_recorded" as const, fromStatus: null,
        message: `Payment recorded as ${order.paymentStatus}`, occurredAt: order.placedAt.toISOString(), toStatus: order.paymentStatus }]),
      ...events.map((event) => ({ actorEmail: event.actorEmail, actorName: event.actorName,
        eventId: event._id.toString(), eventType: event.eventType, fromStatus: event.fromStatus ?? null,
        message: event.message, occurredAt: event.occurredAt.toISOString(), toStatus: event.toStatus ?? null })),
    ].sort((left, right) => left.occurredAt.localeCompare(right.occurredAt));
    return adminOrderDetailSchema.parse({
      ...this.summary(order),
      actions: { fulfilmentTransitions: this.availableFulfilmentTransitions(order), orderTransitions: this.availableOrderTransitions(order) },
      cancelledAt: order.cancelledAt?.toISOString() ?? null, currency: order.currency,
      customer: order.customerSnapshot, discountCode: order.discountCode ?? null, discountPaise: order.discountPaise,
      items: order.items.map((item) => ({ imageUrl: item.imageUrl ?? null, inventoryItemId: item.inventoryItemId.toString(),
        lineTotalPaise: item.lineTotalPaise, productName: item.productName, quantity: item.quantity, sku: item.sku,
        unitPricePaise: item.unitPricePaise, variantTitle: item.variant.title })),
      paymentProvider: order.paymentProvider ?? null, paymentReference: order.paymentReference ?? null,
      placedAt: order.placedAt?.toISOString() ?? null, refundedAt: order.refundedAt?.toISOString() ?? null,
      shippingAddress: { ...order.shippingAddressSnapshot, line2: order.shippingAddressSnapshot.line2 ?? null },
      shippingPaise: order.shippingPaise, subtotalPaise: order.subtotalPaise, taxPaise: order.taxPaise, timeline,
    });
  }

  private async mutation(principal: AdminAuthenticatedPrincipal, orderId: string, changed: boolean): Promise<AdminOrderMutationResult> {
    return adminOrderMutationResultSchema.parse({ changed, order: await this.getOrder(principal, orderId) });
  }

  private async transitionOrderRecord(principal: AdminAuthenticatedPrincipal, order: AdminOrderRecord, to: OrderStatus,
    operationId: string, message: string, eventType: AdminOrderEventType, paymentStatus?: "refunded") {
    if (await this.existingOperation(principal.brandId, order._id.toString(), operationId, eventType, message, to)) return false;
    const changed = await this.repository.transitionOrder({ actor: actor(principal), brandId: principal.brandId, eventType,
      from: order.status, fromStatus: order.status, message, occurredAt: this.now(), operationId,
      orderId: order._id.toString(), ...(paymentStatus === undefined ? {} : { paymentStatus }), to, toStatus: to });
    if (!changed) throw this.conflict("The order changed while this request was being processed.");
    return true;
  }

  private async appendIdempotent(principal: AdminAuthenticatedPrincipal, orderId: string,
    input: Readonly<{ eventType: AdminOrderEventType; message: string; operationId: string }>) {
    if (await this.existingOperation(principal.brandId, orderId, input.operationId, input.eventType, input.message)) return false;
    return this.repository.appendEvent({ actor: actor(principal), brandId: principal.brandId, ...input, occurredAt: this.now(), orderId });
  }

  private async existingOperation(brandId: string, orderId: string, operationId: string,
    eventType: AdminOrderEventType, message: string, toStatus?: string, allowMissing = false): Promise<boolean> {
    const event = await this.repository.findEvent(brandId, orderId, operationId);
    if (event === null) {
      if (allowMissing) return false;
      return false;
    }
    if (event.eventType !== eventType || event.message !== message || (toStatus !== undefined && event.toStatus !== toStatus)) {
      throw this.conflict("This operation ID was already used for different order input.");
    }
    return true;
  }

  private async restoreInventory(brandId: string, order: AdminOrderRecord): Promise<void> {
    const quantities = new Map<string, number>();
    for (const item of order.items) {
      const id = item.inventoryItemId.toString();
      quantities.set(id, (quantities.get(id) ?? 0) + item.quantity);
    }
    for (const [inventoryItemId, quantity] of quantities) {
      await this.inventoryService.returnStock({ brandId, inventoryItemId,
        operationId: `admin_restore_${order._id.toString()}_${inventoryItemId}`,
        orderId: order._id.toString(), quantity });
    }
  }

  private async releaseReservations(brandId: string, order: AdminOrderRecord): Promise<void> {
    for (const item of order.items) {
      try {
        await this.inventoryService.release({ brandId, reservationId: `checkout_${order._id.toString()}_${item.inventoryItemId.toString()}` });
      } catch (error: unknown) {
        if (error instanceof AppError && error.code === ERROR_CODES.NOT_FOUND) continue;
        throw error;
      }
    }
  }

  private availableFulfilmentTransitions(order: AdminOrderRecord): readonly FulfilmentStatus[] {
    if (order.status === "confirmed") return ADMIN_FULFILMENT_TRANSITIONS[order.fulfilmentStatus].filter((status) => status !== "returned");
    if (order.status === "return_requested" && order.fulfilmentStatus === "delivered") return ["returned"];
    return [];
  }

  private availableOrderTransitions(order: AdminOrderRecord): readonly OrderStatus[] {
    return ADMIN_ORDER_TRANSITIONS[order.status].filter((status) => {
      if (status === "cancelled") return !["shipped", "delivered", "returned"].includes(order.fulfilmentStatus);
      if (status === "return_requested") return order.fulfilmentStatus === "delivered";
      if (status === "returned") return order.fulfilmentStatus === "returned";
      if (status === "refunded") {
        return (order.paymentStatus === "paid" || order.paymentStatus === "partially_refunded") &&
          (!(["shipped", "delivered"] as const).includes(order.fulfilmentStatus as "shipped" | "delivered") || order.status === "returned");
      }
      return true;
    });
  }

  private async requireOrder(brandId: string, orderId: string) {
    const order = await this.repository.findOrder(brandId, orderId);
    if (order !== null) return order;
    throw new AppError({ code: ERROR_CODES.NOT_FOUND, message: "Order was not found.", statusCode: 404 });
  }
  private requireDemoMode(): void {
    if (!this.demoMode) throw new AppError({ code: ERROR_CODES.SERVICE_UNAVAILABLE,
      message: "Demo cancellation and refunds are disabled.", statusCode: 503 });
  }
  private badRequest(message: string) { return new AppError({ code: ERROR_CODES.BAD_REQUEST, message, statusCode: 400 }); }
  private conflict(message: string) { return new AppError({ code: ERROR_CODES.CONFLICT, message, statusCode: 409 }); }
}
