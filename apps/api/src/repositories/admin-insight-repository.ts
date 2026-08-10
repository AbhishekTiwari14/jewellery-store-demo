import type { AdminInsightListQuery, InsightStatus } from "@jewellery/contracts";
import type { BusinessInsight, InsightOrderSignals } from "@jewellery/reporting";
import mongoose, { Types } from "mongoose";

import { InsightModel, InventoryItemModel, OrderModel, ProductModel } from "../models/index.js";

export type InsightRecord = Readonly<{
  _id: Types.ObjectId;
  comparisonPeriod: BusinessInsight["comparisonPeriod"];
  confidence: BusinessInsight["confidence"];
  generatedAt: Date;
  insightKey: string;
  observation: string;
  priority: BusinessInsight["priority"];
  ruleId: BusinessInsight["ruleId"];
  status: InsightStatus;
  subject: BusinessInsight["subject"];
  suggestedExperiments: readonly string[];
  supportingNumbers: BusinessInsight["supportingNumbers"];
  title: string;
}>;

export type InventoryInsightSignal = Readonly<{
  available: number;
  id: string;
  label: string;
  productId: string;
  sku: string;
  threshold: number;
}>;

export interface AdminInsightRepositoryPort {
  list(brandId: string, query: AdminInsightListQuery): Promise<Readonly<{ items: readonly InsightRecord[]; totalItems: number }>>;
  loadInventorySignals(brandId: string): Promise<readonly InventoryInsightSignal[]>;
  loadOrderSignals(brandId: string, start: Date, end: Date): Promise<InsightOrderSignals>;
  setStatus(brandId: string, insightId: string, status: InsightStatus): Promise<InsightRecord | null>;
  upsertGenerated(brandId: string, periodStart: Date, periodEnd: Date, generatedAt: Date, insights: readonly BusinessInsight[]): Promise<readonly InsightRecord[]>;
}

type InventoryLean = Readonly<{ _id: Types.ObjectId; lowStockThreshold: number; onHand: number; reserved: number; sku: string }>;
type ProductLean = Readonly<{ _id: Types.ObjectId; name: string; variants: readonly Readonly<{ inventoryItemId: Types.ObjectId; title: string }>[] }>;

export class AdminInsightRepository implements AdminInsightRepositoryPort {
  public async loadInventorySignals(brandId: string): Promise<readonly InventoryInsightSignal[]> {
    const objectId = new Types.ObjectId(brandId);
    const [inventory, products] = await Promise.all([
      InventoryItemModel.find({ brandId: objectId, deletedAt: null }).select("_id lowStockThreshold onHand reserved sku").lean<InventoryLean[]>().exec(),
      ProductModel.find({ brandId: objectId, deletedAt: null, status: "published" }).select("_id name variants.inventoryItemId variants.title").lean<ProductLean[]>().exec(),
    ]);
    const productByInventory = new Map<string, Readonly<{ label: string; productId: string }>>();
    for (const product of products) {
      for (const variant of product.variants) {
        productByInventory.set(variant.inventoryItemId.toString(), { label: `${product.name} · ${variant.title}`, productId: product._id.toString() });
      }
    }
    return inventory.map((item) => {
      const product = productByInventory.get(item._id.toString());
      return {
        available: item.onHand - item.reserved,
        id: item._id.toString(),
        label: product?.label ?? item.sku,
        productId: product?.productId ?? "unlinked",
        sku: item.sku,
        threshold: item.lowStockThreshold,
      };
    });
  }

  public async loadOrderSignals(brandId: string, start: Date, end: Date): Promise<InsightOrderSignals> {
    const base = { brandId: new Types.ObjectId(brandId), createdAt: mongoose.trusted({ $gte: start, $lt: end }) };
    const [paymentAttempts, paymentFailures, settledOrders, refunds] = await Promise.all([
      OrderModel.countDocuments(base),
      OrderModel.countDocuments({ ...base, paymentStatus: mongoose.trusted({ $in: ["failed", "cancelled"] }) }),
      OrderModel.countDocuments({ ...base, paymentStatus: mongoose.trusted({ $in: ["paid", "partially_refunded", "refunded"] }) }),
      OrderModel.countDocuments({ ...base, paymentStatus: mongoose.trusted({ $in: ["partially_refunded", "refunded"] }) }),
    ]);
    return { paymentAttempts, paymentFailures, refunds, settledOrders };
  }

  public async upsertGenerated(brandId: string, periodStart: Date, periodEnd: Date, generatedAt: Date, insights: readonly BusinessInsight[]): Promise<readonly InsightRecord[]> {
    const objectId = new Types.ObjectId(brandId);
    return Promise.all(insights.map((insight) => InsightModel.findOneAndUpdate(
      { brandId: objectId, insightKey: insight.insightKey, periodEnd, periodStart },
      {
        $set: {
          comparisonPeriod: insight.comparisonPeriod,
          confidence: insight.confidence,
          generatedAt,
          observation: insight.observation,
          priority: insight.priority,
          ruleId: insight.ruleId,
          subject: insight.subject,
          suggestedExperiments: insight.suggestedExperiments,
          supportingNumbers: insight.supportingNumbers,
          title: insight.title,
        },
        $setOnInsert: { brandId: objectId, insightKey: insight.insightKey, periodEnd, periodStart, status: "active" },
      },
      { new: true, runValidators: true, upsert: true },
    ).lean<InsightRecord>().exec().then((record) => {
      if (record === null) throw new Error("Generated insight upsert did not return a record.");
      return record;
    })));
  }

  public async list(brandId: string, query: AdminInsightListQuery) {
    const filter = {
      brandId: new Types.ObjectId(brandId),
      ...(query.status === "all" ? {} : { status: query.status }),
    };
    const [items, totalItems] = await Promise.all([
      InsightModel.find(filter).sort({ generatedAt: -1, _id: -1 }).skip((query.page - 1) * query.pageSize).limit(query.pageSize).lean<InsightRecord[]>().exec(),
      InsightModel.countDocuments(filter),
    ]);
    return { items, totalItems };
  }

  public async setStatus(brandId: string, insightId: string, status: InsightStatus): Promise<InsightRecord | null> {
    return InsightModel.findOneAndUpdate(
      { _id: new Types.ObjectId(insightId), brandId: new Types.ObjectId(brandId) },
      { $set: { status } },
      { new: true, runValidators: true },
    ).lean<InsightRecord>().exec();
  }
}
