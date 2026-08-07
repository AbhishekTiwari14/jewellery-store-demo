import type { HydratedDocument, Types } from "mongoose";

import { OrderModel, type Order } from "../models/index.js";

export type OrderCreateInput = Readonly<{
  brandId: Types.ObjectId;
  currency?: "INR";
  customerSnapshot: Readonly<{ email: string; name: string; phone: string }>;
  discountCode?: string;
  discountPaise: number;
  fulfilmentStatus?:
    | "delivered"
    | "packed"
    | "processing"
    | "returned"
    | "shipped"
    | "unfulfilled";
  items: readonly Readonly<{
    imageUrl?: string;
    inventoryItemId: Types.ObjectId;
    lineTotalPaise: number;
    productId: Types.ObjectId;
    productName: string;
    quantity: number;
    sku: string;
    unitPricePaise: number;
    variant: Readonly<{
      colour: string;
      finish: string;
      material: string;
      size?: string;
      title: string;
    }>;
    variantId: Types.ObjectId;
  }>[];
  orderNumber: string;
  paymentStatus?:
    | "authorized"
    | "cancelled"
    | "failed"
    | "paid"
    | "partially_refunded"
    | "pending"
    | "refunded";
  shippingAddressSnapshot: Readonly<{
    city: string;
    countryCode?: "IN";
    line1: string;
    line2?: string;
    postalCode: string;
    recipientName: string;
    state: string;
  }>;
  shippingPaise: number;
  status?:
    | "cancelled"
    | "confirmed"
    | "draft"
    | "payment_pending"
    | "refunded"
    | "return_requested"
    | "returned";
  subtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
}>;

export class OrderRepository {
  public async createOrder(
    input: OrderCreateInput,
  ): Promise<HydratedDocument<Order>> {
    return OrderModel.create(input);
  }
}
