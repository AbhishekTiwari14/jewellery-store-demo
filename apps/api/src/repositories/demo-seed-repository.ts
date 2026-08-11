import type { BrandSeo, StorefrontContent } from "@jewellery/config";
import type { HydratedDocument, Types } from "mongoose";

import {
  AdminAuthAuditModel,
  AdminCatalogueAuditModel,
  AdminConfigurationAuditModel,
  AdminOrderEventModel,
  AdminSessionModel,
  AdminUserModel,
  type AdminUser,
  AnalyticsEventModel,
  BrandModel,
  CartModel,
  CollectionModel,
  CustomerModel,
  CronRunModel,
  CouponClaimModel,
  DiscountModel,
  EmailDeliveryModel,
  InsightModel,
  InventoryItemModel,
  type InventoryItem,
  InventoryMovementModel,
  InventoryReservationModel,
  MetricRollupModel,
  MediaAssetModel,
  OrderModel,
  RazorpayWebhookEventModel,
  ProductModel,
  ReportModel,
  ReportDeliveryModel,
} from "../models/index.js";
import type {
  CollectionCreateInput,
  ProductCreateInput,
} from "./catalogue-repository.js";
import type {
  InventoryItemCreateInput,
  InventoryMovementCreateInput,
} from "./inventory-repository.js";

type BrandSeedRecord = Readonly<{
  _id: Types.ObjectId;
  brandKey: string;
  contact: Readonly<{
    email: string;
    facebookUrl?: string;
    instagramUrl: string;
    pinterestUrl?: string;
    phone: string;
    whatsappPhone: string;
    youtubeUrl?: string;
  }>;
  content: StorefrontContent;
  currency: "INR";
  features: Readonly<{
    analyticsEnabled: boolean;
    discountCodesEnabled: boolean;
    orderTrackingEnabled: boolean;
    searchEnabled: boolean;
  }>;
  legalName: string;
  locale: "en-IN";
  name: string;
  reportRecipients: readonly string[];
  seo: BrandSeo;
  tagline: string;
  theme: Readonly<{
    accentColour: string;
    backgroundColour: string;
    bodyFontFamily: string;
    headingFontFamily: string;
    primaryColour: string;
    secondaryColour: string;
    textColour: string;
  }>;
  timezone: string;
}>;

type CollectionSeedRecord = CollectionCreateInput &
  Readonly<{ _id: Types.ObjectId }>;
type ProductSeedRecord = ProductCreateInput & Readonly<{ _id: Types.ObjectId }>;
type InventorySeedRecord = InventoryItemCreateInput &
  Readonly<{ _id: Types.ObjectId }>;

type OwnerSeedRecord = Readonly<{
  _id: Types.ObjectId;
  brandId: Types.ObjectId;
  email: string;
  name: string;
  passwordHash: string;
  role: "owner" | "viewer";
}>;

const brandScopedModels = [
  AdminAuthAuditModel,
  AdminCatalogueAuditModel,
  AdminConfigurationAuditModel,
  AdminOrderEventModel,
  AdminSessionModel,
  AdminUserModel,
  AnalyticsEventModel,
  CartModel,
  CouponClaimModel,
  CollectionModel,
  CustomerModel,
  DiscountModel,
  EmailDeliveryModel,
  InsightModel,
  InventoryMovementModel,
  InventoryReservationModel,
  InventoryItemModel,
  MetricRollupModel,
  MediaAssetModel,
  OrderModel,
  RazorpayWebhookEventModel,
  ProductModel,
  ReportModel,
  ReportDeliveryModel,
] as const;

const modelInitializers: readonly (() => Promise<unknown>)[] = [
  () => AdminAuthAuditModel.init(),
  () => AdminCatalogueAuditModel.init(),
  () => AdminConfigurationAuditModel.init(),
  () => AdminOrderEventModel.init(),
  () => AdminSessionModel.init(),
  () => AdminUserModel.init(),
  () => AnalyticsEventModel.init(),
  () => BrandModel.init(),
  () => CartModel.init(),
  () => CouponClaimModel.init(),
  () => CollectionModel.init(),
  () => CustomerModel.init(),
  () => CronRunModel.init(),
  () => DiscountModel.init(),
  () => EmailDeliveryModel.init(),
  () => InsightModel.init(),
  () => InventoryItemModel.init(),
  () => InventoryMovementModel.init(),
  () => InventoryReservationModel.init(),
  () => MetricRollupModel.init(),
  () => OrderModel.init(),
  () => RazorpayWebhookEventModel.init(),
  () => ProductModel.init(),
  () => ReportModel.init(),
  () => ReportDeliveryModel.init(),
];

export class DemoSeedRepository {
  public async ensureIndexes(): Promise<void> {
    await Promise.all(modelInitializers.map((initialize) => initialize()));
  }

  public async resetBrandData(brandId: Types.ObjectId): Promise<void> {
    for (const scopedModel of brandScopedModels) {
      await scopedModel.collection.deleteMany({ brandId });
    }

    await CronRunModel.deleteMany({ "brandResults.brandId": brandId }).exec();

    await BrandModel.collection.deleteOne({ _id: brandId });
  }

  public async upsertBrand(input: BrandSeedRecord): Promise<void> {
    const { _id, ...brand } = input;

    await BrandModel.updateOne(
      { _id },
      { $set: brand, $setOnInsert: { _id } },
      { runValidators: true, upsert: true },
    ).exec();
  }

  public async upsertDiscount(input: Readonly<{ _id: Types.ObjectId; brandId: Types.ObjectId; code: string; description: string; discountType: "percentage"; maximumDiscountPaise: number; minimumOrderPaise: number; name: string; percentageBps: number; usageLimit: number }>): Promise<void> {
    const { _id, ...discount } = input;
    await DiscountModel.updateOne({ _id }, { $set: { ...discount, active: true, deletedAt: null, expiresAt: null, fixedAmountPaise: null, restrictions: { categories: [], collectionIds: [], productIds: [] }, startsAt: null }, $setOnInsert: { _id, claimedCount: 0, redeemedCount: 0 } }, { runValidators: true, upsert: true });
  }

  public async upsertCollection(input: CollectionSeedRecord): Promise<void> {
    const { _id, ...collection } = input;

    await CollectionModel.updateOne(
      { _id },
      { $set: collection, $setOnInsert: { _id } },
      { runValidators: true, upsert: true },
    ).exec();
  }

  public async ensureInventoryItem(
    input: InventorySeedRecord,
  ): Promise<{ created: boolean; item: HydratedDocument<InventoryItem> }> {
    const existingItem = await InventoryItemModel.findById(input._id).exec();

    if (existingItem !== null) {
      existingItem.lowStockThreshold = input.lowStockThreshold;
      await existingItem.save();
      return { created: false, item: existingItem };
    }

    const item = await InventoryItemModel.create(input);
    return { created: true, item };
  }

  public async ensureOpeningMovement(
    input: InventoryMovementCreateInput,
  ): Promise<void> {
    const movementExists = await InventoryMovementModel.exists({
      brandId: input.brandId,
      sourceKey: input.sourceKey,
    });

    if (movementExists === null) {
      await InventoryMovementModel.create(input);
    }
  }

  public async upsertProduct(input: ProductSeedRecord): Promise<void> {
    const { _id, ...product } = input;

    await ProductModel.updateOne(
      { _id },
      { $set: product, $setOnInsert: { _id } },
      { runValidators: true, upsert: true },
    ).exec();
  }

  public async upsertAdmin(input: OwnerSeedRecord): Promise<HydratedDocument<AdminUser>> {
    const { _id, ...admin } = input;

    const adminUser = await AdminUserModel.findOneAndUpdate(
      { _id },
      {
        $set: { ...admin, isActive: true },
        $setOnInsert: { _id },
      },
      { new: true, runValidators: true, upsert: true },
    ).exec();

    if (adminUser === null) {
      throw new Error("Failed to create a demo admin account.");
    }

    return adminUser;
  }

  public async countSeededRecords(brandId: Types.ObjectId): Promise<{
    collections: number;
    inventoryItems: number;
    movements: number;
    products: number;
  }> {
    const [collections, inventoryItems, movements, products] = await Promise.all([
      CollectionModel.countDocuments({ brandId }),
      InventoryItemModel.countDocuments({ brandId }),
      InventoryMovementModel.countDocuments({ brandId }),
      ProductModel.countDocuments({ brandId }),
    ]);

    return { collections, inventoryItems, movements, products };
  }
}
