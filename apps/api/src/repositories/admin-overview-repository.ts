import type {
  AdminInventoryOverview,
  FulfilmentStatus,
  OrderStatus,
  PaymentStatus,
} from "@jewellery/contracts";
import mongoose, { Types } from "mongoose";

import {
  InventoryItemModel,
  MetricRollupModel,
  OrderModel,
  ProductModel,
} from "../models/index.js";

type RecentOrderLean = Readonly<{
  createdAt: Date;
  customerSnapshot: Readonly<{ name: string }>;
  fulfilmentStatus: FulfilmentStatus;
  items: readonly Readonly<{ quantity: number }>[];
  orderNumber: string;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  totalPaise: number;
}>;

type InventoryLean = Readonly<{
  _id: Types.ObjectId;
  lowStockThreshold: number;
  onHand: number;
  reserved: number;
  sku: string;
}>;

type ProductInventoryLean = Readonly<{
  name: string;
  variants: readonly Readonly<{
    inventoryItemId: Types.ObjectId;
    title: string;
  }>[];
}>;

export interface AdminOverviewRepositoryPort {
  loadAnalyticsOverview(brandId: string, from: Date): Promise<AdminAnalyticsOverviewRecord>;
  loadInventoryOverview(brandId: string): Promise<AdminInventoryOverview>;
  loadOrderOverview(brandId: string): Promise<AdminOrderOverviewRecord>;
}

export type AdminAnalyticsOverviewRecord = Readonly<{
  access: "granted";
  conversionPercent: number;
  orders: number;
  revenuePaise: number;
  sessions: number;
}>;

export type AdminOrderOverviewRecord = Readonly<{
  access: "granted";
  awaitingFulfilment: number;
  paidOrderValuePaise: number;
  paymentAttention: number;
  recentOrders: readonly Readonly<{
    createdAt: string;
    customerName: string;
    fulfilmentStatus: FulfilmentStatus;
    itemCount: number;
    orderNumber: string;
    paymentStatus: PaymentStatus;
    status: OrderStatus;
    totalPaise: number;
  }>[];
  totalOrders: number;
}>;

export class AdminOverviewRepository implements AdminOverviewRepositoryPort {
  public async loadAnalyticsOverview(brandId: string, from: Date): Promise<AdminAnalyticsOverviewRecord> {
    const rows = await MetricRollupModel.find({
      brandId: new Types.ObjectId(brandId),
      day: mongoose.trusted({ $gte: from }),
      dimensionKey: "all",
      metricKey: mongoose.trusted({ $in: ["orders", "revenue_paise", "sessions"] }),
    }).select("metricKey value").lean<readonly { metricKey: string; value: number }[]>().exec();
    const value = (metric: string) => rows.filter((row) => row.metricKey === metric).reduce((sum, row) => sum + row.value, 0);
    const sessions = value("sessions");
    const orders = value("orders");
    return {
      access: "granted",
      conversionPercent: sessions === 0 ? 0 : Number(((orders / sessions) * 100).toFixed(2)),
      orders,
      revenuePaise: value("revenue_paise"),
      sessions,
    };
  }

  public async loadOrderOverview(
    brandId: string,
  ): Promise<AdminOrderOverviewRecord> {
    const objectId = new Types.ObjectId(brandId);
    const [
      totalOrders,
      awaitingFulfilment,
      paymentAttention,
      paidOrderValue,
      recentOrders,
    ] = await Promise.all([
      OrderModel.countDocuments({ brandId: objectId }),
      OrderModel.countDocuments({
        brandId: objectId,
        fulfilmentStatus: mongoose.trusted({ $nin: ["delivered", "returned"] }),
        paymentStatus: "paid",
      }),
      OrderModel.countDocuments({
        brandId: objectId,
        paymentStatus: mongoose.trusted({ $in: ["failed", "pending"] }),
      }),
      OrderModel.aggregate<{ _id: null; total: number }>([
        { $match: { brandId: objectId, paymentStatus: "paid" } },
        { $group: { _id: null, total: { $sum: "$totalPaise" } } },
      ]).exec(),
      OrderModel.find({ brandId: objectId })
        .sort({ createdAt: -1, _id: -1 })
        .limit(8)
        .select(
          "createdAt customerSnapshot.name fulfilmentStatus items.quantity orderNumber paymentStatus status totalPaise",
        )
        .lean<RecentOrderLean[]>()
        .exec(),
    ]);

    return {
      access: "granted",
      awaitingFulfilment,
      paidOrderValuePaise: paidOrderValue[0]?.total ?? 0,
      paymentAttention,
      recentOrders: recentOrders.map((order) => ({
        createdAt: order.createdAt.toISOString(),
        customerName: order.customerSnapshot.name,
        fulfilmentStatus: order.fulfilmentStatus,
        itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
        orderNumber: order.orderNumber,
        paymentStatus: order.paymentStatus,
        status: order.status,
        totalPaise: order.totalPaise,
      })),
      totalOrders,
    };
  }

  public async loadInventoryOverview(
    brandId: string,
  ): Promise<AdminInventoryOverview> {
    const objectId = new Types.ObjectId(brandId);
    const inventory = await InventoryItemModel.find({
      brandId: objectId,
      deletedAt: null,
    })
      .select("_id lowStockThreshold onHand reserved sku")
      .lean<InventoryLean[]>()
      .exec();
    const lowStock = inventory
      .map((item) => ({ ...item, available: item.onHand - item.reserved }))
      .filter((item) => item.available <= item.lowStockThreshold)
      .sort((left, right) =>
        left.available === right.available
          ? left.sku.localeCompare(right.sku)
          : left.available - right.available,
      );
    const alertInventoryIds = lowStock.slice(0, 8).map((item) => item._id);
    const products =
      alertInventoryIds.length === 0
        ? []
        : await ProductModel.find({
            brandId: objectId,
            deletedAt: null,
            "variants.inventoryItemId": mongoose.trusted({
              $in: alertInventoryIds,
            }),
          })
            .select("name variants.inventoryItemId variants.title")
            .lean<ProductInventoryLean[]>()
            .exec();
    const productByInventoryId = new Map<
      string,
      Readonly<{ productName: string; variantTitle: string }>
    >();

    for (const product of products) {
      for (const variant of product.variants) {
        productByInventoryId.set(variant.inventoryItemId.toString(), {
          productName: product.name,
          variantTitle: variant.title,
        });
      }
    }

    return {
      access: "granted",
      alerts: lowStock.slice(0, 8).map((item) => {
        const product = productByInventoryId.get(item._id.toString());
        return {
          available: item.available,
          inventoryItemId: item._id.toString(),
          lowStockThreshold: item.lowStockThreshold,
          onHand: item.onHand,
          productName: product?.productName ?? null,
          reserved: item.reserved,
          sku: item.sku,
          variantTitle: product?.variantTitle ?? null,
        };
      }),
      availableUnits: inventory.reduce(
        (sum, item) => sum + item.onHand - item.reserved,
        0,
      ),
      lowStockItems: lowStock.length,
      outOfStockItems: lowStock.filter((item) => item.available === 0).length,
      reservedUnits: inventory.reduce((sum, item) => sum + item.reserved, 0),
      totalItems: inventory.length,
    };
  }
}
