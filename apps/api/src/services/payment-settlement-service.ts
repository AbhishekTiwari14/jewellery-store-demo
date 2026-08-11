import type { CheckoutOrderRecord, OrderRepositoryPort } from "../repositories/order-repository.js";
import { OrderRepository } from "../repositories/order-repository.js";
import { CartRepository, type CartRepositoryPort } from "../repositories/cart-repository.js";
import { DiscountService, type DiscountServicePort } from "./discount-service.js";
import { InventoryService, type InventoryServicePort } from "./inventory-service.js";
import type { PaymentResult } from "./payment-provider.js";

export function checkoutReservationId(orderId: string, inventoryItemId: string): string { return `checkout_${orderId}_${inventoryItemId}`; }

export interface PaymentSettlementServicePort {
  settle(input: Readonly<{ brandId: string; cartId?: string; order: CheckoutOrderRecord; payment: PaymentResult }>): Promise<CheckoutOrderRecord>;
}

export class PaymentSettlementService implements PaymentSettlementServicePort {
  public constructor(
    private readonly inventory: InventoryServicePort = new InventoryService(),
    private readonly discounts: DiscountServicePort = new DiscountService(),
    private readonly orders: OrderRepositoryPort = new OrderRepository(),
    private readonly carts: Pick<CartRepositoryPort, "markConverted"> = new CartRepository(),
    private readonly now: () => Date = () => new Date(),
  ) {}

  public async settle(input: Readonly<{ brandId: string; cartId?: string; order: CheckoutOrderRecord; payment: PaymentResult }>): Promise<CheckoutOrderRecord> {
    if (input.order.paymentStatus !== "pending") return input.order;
    if (input.payment.paymentStatus === "paid") {
      for (const item of input.order.items) await this.inventory.commitSale({ brandId: input.brandId, orderId: input.order._id, reservationId: checkoutReservationId(input.order._id, item.inventoryItemId.toString()) });
      await this.discounts.commit(input.brandId, input.order.checkoutIdempotencyKey);
    } else if (input.payment.paymentStatus === "failed" || input.payment.paymentStatus === "cancelled") {
      for (const item of input.order.items) await this.inventory.release({ brandId: input.brandId, reservationId: checkoutReservationId(input.order._id, item.inventoryItemId.toString()) });
      await this.discounts.release(input.brandId, input.order.checkoutIdempotencyKey);
    }
    const settled = await this.orders.recordCheckoutPayment({ brandId: input.brandId, checkoutIdempotencyKey: input.order.checkoutIdempotencyKey, now: this.now(), payment: input.payment });
    const cartId = input.cartId ?? settled.anonymousCartId;
    if (settled.paymentStatus === "paid" && cartId !== undefined) await this.carts.markConverted({ brandId: input.brandId, cartId });
    return settled;
  }
}
