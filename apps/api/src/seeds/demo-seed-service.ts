import { createHash } from "node:crypto";

import { hash as hashPassword } from "bcryptjs";
import { Types } from "mongoose";

import { DemoSeedRepository } from "../repositories/demo-seed-repository.js";
import {
  DEMO_BRAND_KEY,
  DEMO_OWNER_EMAIL,
  DEMO_VIEWER_EMAIL,
  DEMO_VIEWER_PASSWORD,
  demoCollections,
  demoProducts,
} from "./demo-data.js";

const seedPublishedAt = new Date("2026-01-15T06:30:00.000Z");

export type DemoSeedSummary = Readonly<{
  brandKey: string;
  collections: number;
  inventoryItems: number;
  movements: number;
  ownerEmail: string;
  viewerEmail: string;
  products: number;
  variants: number;
}>;

type SeedDemoOptions = Readonly<{
  demoMode: boolean;
  ownerPassword: string;
  reset: boolean;
}>;

export function deterministicObjectId(key: string): Types.ObjectId {
  const hex = createHash("sha256").update(key, "utf8").digest("hex").slice(0, 24);
  return new Types.ObjectId(hex);
}

export async function seedDemoData(
  options: SeedDemoOptions,
  repository: DemoSeedRepository = new DemoSeedRepository(),
): Promise<DemoSeedSummary> {
  if (!options.demoMode) {
    throw new Error("Demo seed commands require DEMO_MODE=true.");
  }

  const brandId = deterministicObjectId(`brand:${DEMO_BRAND_KEY}`);

  if (options.reset) {
    await repository.resetBrandData(brandId);
  }

  await repository.ensureIndexes();
  await repository.upsertBrand({
    _id: brandId,
    brandKey: DEMO_BRAND_KEY,
    contact: {
      email: "care@lunarae.example",
      instagramUrl: "https://instagram.com/lunarae_demo",
      phone: "+919000000001",
      whatsappPhone: "+919000000002",
    },
    content: {
      announcement: { enabled: true, text: "Complimentary insured delivery across India." },
      collections: { body: "Distinct worlds, united by thoughtful proportion and an eye for lasting detail.", eyebrow: "Signature stories", heading: "Explore the collections." },
      footerDescription: "Modern heirlooms, imagined under moonlight and selected with intention.",
      hero: { body: "Modern heirlooms, imagined under moonlight.", eyebrow: "The new jewellery atelier", heading: "Jewellery for rituals, milestones and every day.", primaryCtaLabel: "Explore the collections", primaryCtaPath: "/collections", secondaryCtaLabel: "Search every piece", secondaryCtaPath: "/search" },
      productSections: {
        bestSellers: { body: "Enduring favourites that return to the jewellery box day after day.", eyebrow: "Most loved", heading: "Best sellers." },
        featured: { body: "A house selection of silhouettes chosen for their balance, light and character.", eyebrow: "The edit", heading: "Featured pieces." },
        newArrivals: { body: "Fresh forms and finishes, newly added to the atelier.", eyebrow: "Just arrived", heading: "New arrivals." },
      },
      trustItems: [{ body: "Details presented with clarity and care.", title: "Considered craft" }, { body: "A reassuring journey from order to arrival.", title: "Attentive delivery" }, { body: "Direct support when a little guidance helps.", title: "Personal service" }],
    },
    currency: "INR",
    features: {
      analyticsEnabled: true,
      discountCodesEnabled: true,
      orderTrackingEnabled: true,
      searchEnabled: true,
    },
    legalName: "Lunarae Jewellery Demo Private Limited (Fictional)",
    locale: "en-IN",
    name: "Lunarae Jewellery Demo",
    reportRecipients: ["owner@lunarae.example"],
    seo: { description: "Modern fictional jewellery for rituals, milestones and every day.", title: "Lunarae Jewellery Demo" },
    tagline: "Modern heirlooms, imagined under moonlight.",
    theme: {
      accentColour: "#B8894A",
      backgroundColour: "#FAF7F2",
      bodyFontFamily: "Inter",
      headingFontFamily: "Cormorant Garamond",
      primaryColour: "#241B18",
      secondaryColour: "#E9DED2",
      textColour: "#332925",
    },
    timezone: "Asia/Kolkata",
  });
  await repository.upsertDiscount({
    _id: deterministicObjectId("discount:WELCOME10"), brandId, code: "WELCOME10",
    description: "Ten percent off eligible demo orders, capped at ₹5,000.", discountType: "percentage",
    maximumDiscountPaise: 500_000, minimumOrderPaise: 1_000_000, name: "Welcome 10%", percentageBps: 1_000, usageLimit: 10_000,
  });

  const collectionIds = new Map<string, Types.ObjectId>();

  for (const [index, collection] of demoCollections.entries()) {
    const collectionId = deterministicObjectId(`collection:${collection.slug}`);
    collectionIds.set(collection.slug, collectionId);
    await repository.upsertCollection({
      _id: collectionId,
      brandId,
      description: collection.description,
      heroImageUrl: collection.heroImageUrl,
      isFeatured: true,
      name: collection.name,
      publishedAt: seedPublishedAt,
      seo: {
        description: collection.description,
        title: `${collection.name} | Lunarae Jewellery Demo`,
      },
      slug: collection.slug,
      sortOrder: index,
    });
  }

  let variantCount = 0;

  for (const [productIndex, product] of demoProducts.entries()) {
    const collectionId = collectionIds.get(product.collectionSlug);

    if (collectionId === undefined) {
      throw new Error(`Missing demo collection ${product.collectionSlug}.`);
    }

    const variants = [];

    for (const [variantIndex, variant] of product.variants.entries()) {
      const sku = `${product.skuPrefix}-${variant.skuSuffix}`;
      const inventoryItemId = deterministicObjectId(`inventory:${sku}`);
      const openingOnHand = 7 + ((productIndex + variantIndex) % 8);
      const openingReserved = (productIndex + variantIndex) % 3;
      const inventory = await repository.ensureInventoryItem({
        _id: inventoryItemId,
        brandId,
        lowStockThreshold: 3,
        onHand: openingOnHand,
        reserved: openingReserved,
        sku,
      });

      await repository.ensureOpeningMovement({
        brandId,
        inventoryItemId,
        note: inventory.created
          ? "Opening balance created by the Lunarae demo seed."
          : "Opening balance ledger restored for existing demo inventory.",
        occurredAt: seedPublishedAt,
        onHandAfter: inventory.item.onHand,
        onHandDelta: inventory.item.onHand,
        referenceId: sku,
        referenceType: "seed",
        reservedAfter: 0,
        reservedDelta: 0,
        sourceKey: `demo-purchase:${sku}`,
        type: "purchase",
      });

      if (inventory.item.reserved > 0) {
        await repository.ensureOpeningMovement({
          brandId,
          inventoryItemId,
          note: "Opening reservation created by the Lunarae demo seed.",
          occurredAt: seedPublishedAt,
          onHandAfter: inventory.item.onHand,
          onHandDelta: 0,
          referenceId: sku,
          referenceType: "seed",
          reservedAfter: inventory.item.reserved,
          reservedDelta: inventory.item.reserved,
          sourceKey: `demo-reservation:${sku}`,
          type: "reservation",
        });
      }

      variants.push({
        _id: deterministicObjectId(`variant:${sku}`),
        colour: variant.colour,
        compareAtPricePaise: variant.pricePaise + 650_000,
        finish: variant.finish,
        inventoryItemId,
        isActive: true,
        material: variant.material,
        pricePaise: variant.pricePaise,
        size: variant.size,
        sku,
        title: variant.title,
        weightGrams: variant.weightGrams,
      });
      variantCount += 1;
    }

    await repository.upsertProduct({
      _id: deterministicObjectId(`product:${product.slug}`),
      badges: product.badges,
      brandId,
      category: product.category,
      collectionIds: [collectionId],
      description: product.description,
      isFeatured: product.isFeatured,
      media: [
        {
          alt: `${product.name} by the fictional Lunarae Jewellery Demo brand`,
          sortOrder: 0,
          url: product.imageUrl,
        },
      ],
      name: product.name,
      publishedAt: seedPublishedAt,
      seo: {
        description: product.shortDescription,
        title: `${product.name} | Lunarae Jewellery Demo`,
      },
      shortDescription: product.shortDescription,
      slug: product.slug,
      status: "published",
      tags: product.tags,
      variants,
    });
  }

  const passwordHash = await hashPassword(options.ownerPassword, 12);
  await repository.upsertAdmin({
    _id: deterministicObjectId(`admin:${DEMO_OWNER_EMAIL}`),
    brandId,
    email: DEMO_OWNER_EMAIL,
    name: "Lunarae Demo Owner",
    passwordHash,
    role: "owner",
  });
  await repository.upsertAdmin({
    _id: deterministicObjectId(`admin:${DEMO_VIEWER_EMAIL}`),
    brandId,
    email: DEMO_VIEWER_EMAIL,
    name: "Public Demo Viewer",
    passwordHash: await hashPassword(DEMO_VIEWER_PASSWORD, 12),
    role: "viewer",
  });

  const counts = await repository.countSeededRecords(brandId);

  return {
    brandKey: DEMO_BRAND_KEY,
    collections: counts.collections,
    inventoryItems: counts.inventoryItems,
    movements: counts.movements,
    ownerEmail: DEMO_OWNER_EMAIL,
    viewerEmail: DEMO_VIEWER_EMAIL,
    products: counts.products,
    variants: variantCount,
  };
}
