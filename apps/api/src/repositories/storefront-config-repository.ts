import {
  parseStoredStorefrontMerchandising,
  type DefaultStorefrontMerchandisingInput,
  type StorefrontMerchandising,
} from "@jewellery/config";
import mongoose, { Types } from "mongoose";

import {
  AdminConfigurationAuditModel,
  BrandModel,
  CollectionModel,
  ProductModel,
  StorefrontConfigModel,
} from "../models/index.js";

export type StorefrontConfigSnapshot = Readonly<{
  configuration: StorefrontMerchandising;
  updatedAt: Date;
}>;

export type StorefrontReferenceState = Readonly<{
  collectionIds: ReadonlySet<string>;
  collectionSlugs: ReadonlySet<string>;
  productIds: ReadonlySet<string>;
  productSlugs: ReadonlySet<string>;
}>;

export type StorefrontConfigActor = Readonly<{
  adminUserId: string;
  brandId: string;
  name: string;
}>;

export interface StorefrontConfigRepositoryPort {
  appendUpdateAudit(actor: StorefrontConfigActor): Promise<void>;
  findByBrandId(brandId: string): Promise<StorefrontConfigSnapshot | null>;
  findPublicReferences(
    brandId: string,
    configuration: StorefrontMerchandising,
  ): Promise<StorefrontReferenceState>;
  findBrandDefaults(
    brandId: string,
  ): Promise<DefaultStorefrontMerchandisingInput | null>;
  referencesExist(
    brandId: string,
    configuration: StorefrontMerchandising,
  ): Promise<boolean>;
  upsert(
    brandId: string,
    configuration: StorefrontMerchandising,
  ): Promise<StorefrontConfigSnapshot>;
}

function entitySlugs(configuration: StorefrontMerchandising): Readonly<{
  collections: string[];
  products: string[];
}> {
  const collections = new Set<string>();
  const products = new Set<string>();
  const paths = [
    ...configuration.heroCarousel.slides.map((slide) => slide.href),
    ...configuration.heroCarousel.slides.map((slide) => slide.secondaryHref),
    configuration.announcementBar.href,
    configuration.promoPopup.href,
    ...configuration.promotionalBanners.map((banner) => banner.href),
  ];

  for (const path of paths) {
    if (path === undefined) continue;
    const match = /^\/(collections|products)\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(
      path,
    );
    if (match?.[1] === "collections" && match[2] !== undefined) {
      collections.add(match[2]);
    } else if (match?.[1] === "products" && match[2] !== undefined) {
      products.add(match[2]);
    }
  }

  return { collections: [...collections], products: [...products] };
}

function omitNullValues(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(omitNullValues);
  if (typeof value !== "object" || value === null) return value;

  return Object.fromEntries(
    Object.entries(value)
      .filter(([, item]) => item !== null)
      .map(([key, item]) => [key, omitNullValues(item)]),
  );
}

function configurationFromRecord(record: {
  announcementBar: unknown;
  featuredMerchandising: unknown;
  floatingContact: unknown;
  heroCarousel: unknown;
  homepageSections: unknown;
  promoPopup: unknown;
  promotionalBanners: unknown;
  storeMode: unknown;
  storeNotice: unknown;
}): StorefrontMerchandising {
  const serialized = omitNullValues(JSON.parse(
    JSON.stringify({
      announcementBar: record.announcementBar,
      featuredMerchandising: record.featuredMerchandising,
      floatingContact: record.floatingContact,
      heroCarousel: record.heroCarousel,
      homepageSections: record.homepageSections,
      promoPopup: record.promoPopup,
      promotionalBanners: record.promotionalBanners,
      storeMode: record.storeMode,
      storeNotice: record.storeNotice,
    }),
  ) as unknown);
  return parseStoredStorefrontMerchandising(serialized);
}

export class StorefrontConfigRepository
  implements StorefrontConfigRepositoryPort
{
  public async findBrandDefaults(
    brandId: string,
  ): Promise<DefaultStorefrontMerchandisingInput | null> {
    const brand = await BrandModel.findOne({
      _id: new Types.ObjectId(brandId),
      deletedAt: null,
    })
      .select("contact content.announcement")
      .lean()
      .exec();
    if (brand === null) return null;

    return {
      announcement: {
        enabled: brand.content.announcement.enabled,
        text: brand.content.announcement.text,
      },
      contact: {
        email: brand.contact.email,
        phone: brand.contact.phone,
        ...(brand.contact.whatsappPhone == null
          ? {}
          : { whatsappPhone: brand.contact.whatsappPhone }),
      },
    };
  }

  public async findByBrandId(
    brandId: string,
  ): Promise<StorefrontConfigSnapshot | null> {
    const record = await StorefrontConfigModel.findOne({
      brandId: new Types.ObjectId(brandId),
    })
      .lean()
      .exec();
    if (record === null) return null;

    return {
      configuration: configurationFromRecord(record),
      updatedAt: record.updatedAt,
    };
  }

  public async upsert(
    brandId: string,
    configuration: StorefrontMerchandising,
  ): Promise<StorefrontConfigSnapshot> {
    const record = await StorefrontConfigModel.findOneAndUpdate(
      { brandId: new Types.ObjectId(brandId) },
      {
        $set: configuration,
        $setOnInsert: {
          brandId: new Types.ObjectId(brandId),
          version: 1,
        },
      },
      { new: true, runValidators: true, upsert: true },
    )
      .lean()
      .exec();

    if (record === null) {
      throw new Error("Failed to persist storefront configuration.");
    }

    return {
      configuration: configurationFromRecord(record),
      updatedAt: record.updatedAt,
    };
  }

  public async referencesExist(
    brandId: string,
    configuration: StorefrontMerchandising,
  ): Promise<boolean> {
    const owner = new Types.ObjectId(brandId);
    const slugs = entitySlugs(configuration);
    const { collectionIds, productIds } =
      configuration.featuredMerchandising;
    const [collectionIdCount, productIdCount, collectionSlugCount, productSlugCount] =
      await Promise.all([
        CollectionModel.countDocuments({
          _id: mongoose.trusted({ $in: collectionIds.map((id) => new Types.ObjectId(id)) }),
          brandId: owner,
          deletedAt: null,
          publishedAt: mongoose.trusted({ $ne: null, $lte: new Date() }),
        }),
        ProductModel.countDocuments({
          _id: mongoose.trusted({ $in: productIds.map((id) => new Types.ObjectId(id)) }),
          brandId: owner,
          deletedAt: null,
          publishedAt: mongoose.trusted({ $ne: null, $lte: new Date() }),
          status: "published",
        }),
        CollectionModel.countDocuments({
          brandId: owner,
          deletedAt: null,
          slug: mongoose.trusted({ $in: slugs.collections }),
        }),
        ProductModel.countDocuments({
          brandId: owner,
          deletedAt: null,
          slug: mongoose.trusted({ $in: slugs.products }),
        }),
      ]);

    return (
      collectionIdCount === collectionIds.length &&
      productIdCount === productIds.length &&
      collectionSlugCount === slugs.collections.length &&
      productSlugCount === slugs.products.length
    );
  }

  public async findPublicReferences(
    brandId: string,
    configuration: StorefrontMerchandising,
  ): Promise<StorefrontReferenceState> {
    const owner = new Types.ObjectId(brandId);
    const slugs = entitySlugs(configuration);
    const { collectionIds, productIds } =
      configuration.featuredMerchandising;
    const [collections, products] = await Promise.all([
      CollectionModel.find({
        brandId: owner,
        deletedAt: null,
        publishedAt: mongoose.trusted({ $ne: null, $lte: new Date() }),
        $or: [
          { _id: mongoose.trusted({ $in: collectionIds.map((id) => new Types.ObjectId(id)) }) },
          { slug: mongoose.trusted({ $in: slugs.collections }) },
        ],
      })
        .select("_id slug")
        .lean()
        .exec(),
      ProductModel.find({
        brandId: owner,
        deletedAt: null,
        status: "published",
        publishedAt: mongoose.trusted({ $ne: null, $lte: new Date() }),
        $or: [
          { _id: mongoose.trusted({ $in: productIds.map((id) => new Types.ObjectId(id)) }) },
          { slug: mongoose.trusted({ $in: slugs.products }) },
        ],
      })
        .select("_id slug")
        .lean()
        .exec(),
    ]);

    return {
      collectionIds: new Set(collections.map((item) => item._id.toString())),
      collectionSlugs: new Set(collections.map((item) => item.slug)),
      productIds: new Set(products.map((item) => item._id.toString())),
      productSlugs: new Set(products.map((item) => item.slug)),
    };
  }

  public async appendUpdateAudit(
    actor: StorefrontConfigActor,
  ): Promise<void> {
    await AdminConfigurationAuditModel.create({
      action: "storefront_configuration_updated",
      actorAdminUserId: new Types.ObjectId(actor.adminUserId),
      actorName: actor.name,
      brandId: new Types.ObjectId(actor.brandId),
      changeSummary: ["Updated storefront merchandising configuration."],
    });
  }
}
