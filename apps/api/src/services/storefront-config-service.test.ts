import {
  createDefaultStorefrontMerchandising,
  storefrontMerchandisingSchema,
  type BrandConfig,
  type StorefrontMerchandising,
} from "@jewellery/config";
import { Types } from "mongoose";
import { describe, expect, it, vi } from "vitest";

import type {
  StorefrontConfigActor,
  StorefrontConfigRepositoryPort,
  StorefrontConfigSnapshot,
  StorefrontReferenceState,
} from "../repositories/storefront-config-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import { StorefrontConfigService } from "./storefront-config-service.js";

const brandId = new Types.ObjectId().toString();
const productId = new Types.ObjectId().toString();
const collectionId = new Types.ObjectId().toString();
const defaults = {
  announcement: { enabled: true, text: "Complimentary insured delivery." },
  contact: {
    email: "care@example.test",
    phone: "+919000000001",
    whatsappPhone: "+919000000002",
  },
} as const;
const brand: BrandConfig = {
  brandId,
  contact: defaults.contact,
  content: {
    announcement: defaults.announcement,
    collections: {
      body: "Collection body",
      eyebrow: "Collections",
      heading: "Our collections",
    },
    footerDescription: "Considered jewellery.",
    hero: {
      body: "Hero body",
      eyebrow: "Atelier",
      heading: "Hero heading",
      primaryCtaLabel: "Collections",
      primaryCtaPath: "/collections",
      secondaryCtaLabel: "Search",
      secondaryCtaPath: "/search",
    },
    productSections: {
      bestSellers: { body: "Body", eyebrow: "Best", heading: "Best sellers" },
      featured: { body: "Body", eyebrow: "Edit", heading: "Featured" },
      newArrivals: { body: "Body", eyebrow: "New", heading: "New arrivals" },
    },
    trustItems: [{ body: "Carefully made", title: "Craft" }],
  },
  currency: "INR",
  features: {
    analyticsEnabled: true,
    discountCodesEnabled: true,
    orderTrackingEnabled: true,
    searchEnabled: true,
  },
  locale: "en-IN",
  name: "Configurable Jewellery",
  theme: {
    accentColour: "#B8894A",
    backgroundColour: "#FAF7F2",
    bodyFontFamily: "Inter",
    headingFontFamily: "Georgia",
    primaryColour: "#241B18",
    secondaryColour: "#E9DED2",
    textColour: "#332925",
  },
  timezone: "Asia/Kolkata",
};
const principal: AdminAuthenticatedPrincipal = {
  brandId,
  brandName: brand.name,
  expiresAt: new Date("2026-09-30T00:00:00.000Z"),
  permissions: ["marketing.manage"],
  sessionId: new Types.ObjectId().toString(),
  user: {
    email: "owner@example.test",
    id: new Types.ObjectId().toString(),
    name: "Owner",
    role: "owner",
  },
};

const emptyReferences: StorefrontReferenceState = {
  collectionIds: new Set(),
  collectionSlugs: new Set(),
  productIds: new Set(),
  productSlugs: new Set(),
};

class FakeStorefrontConfigRepository implements StorefrontConfigRepositoryPort {
  public audit: StorefrontConfigActor | undefined;
  public configuration: StorefrontConfigSnapshot | null = null;
  public defaultsAvailable = true;
  public referencesExistResult = true;
  public publicReferences: StorefrontReferenceState = emptyReferences;
  public readError: Error | undefined;

  public async appendUpdateAudit(actor: StorefrontConfigActor): Promise<void> {
    this.audit = actor;
  }

  public async findBrandDefaults() {
    return this.defaultsAvailable ? defaults : null;
  }

  public async findByBrandId(): Promise<StorefrontConfigSnapshot | null> {
    if (this.readError !== undefined) throw this.readError;
    return this.configuration;
  }

  public async findPublicReferences(): Promise<StorefrontReferenceState> {
    return this.publicReferences;
  }

  public async referencesExist(): Promise<boolean> {
    return this.referencesExistResult;
  }

  public async upsert(
    _brandId: string,
    configuration: StorefrontMerchandising,
  ): Promise<StorefrontConfigSnapshot> {
    this.configuration = {
      configuration,
      updatedAt: new Date("2026-09-09T10:00:00.000Z"),
    };
    return this.configuration;
  }
}

describe("StorefrontConfigService", () => {
  it("requires Owner permission to change store mode but permits ordinary merchandising edits", async () => {
    const repository = new FakeStorefrontConfigRepository();
    const service = new StorefrontConfigService(repository);
    const editor: AdminAuthenticatedPrincipal = { ...principal, user: { ...principal.user, role: "marketing" } };
    const defaultsConfig = createDefaultStorefrontMerchandising(defaults);

    await expect(service.updateConfiguration(editor, { ...defaultsConfig, storeMode: "catalogue" })).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });
    expect(repository.configuration).toBeNull();

    const updated = await service.updateConfiguration(editor, { ...defaultsConfig, storeNotice: { enabled: true, message: "Shipping delayed" } });
    expect(updated.configuration.storeNotice.message).toBe("Shipping delayed");
  });
  it("returns normalized legacy-compatible defaults when no document exists", async () => {
    const service = new StorefrontConfigService(
      new FakeStorefrontConfigRepository(),
    );

    const result = await service.getPublicConfiguration(brand);

    expect(result.announcementBar.text).toBe(defaults.announcement.text);
    expect(result.heroCarousel).toMatchObject({
      autoplay: true,
      enabled: true,
      intervalMs: 6_000,
      slides: [],
    });
    expect(result.homepageSections).toHaveLength(4);
  });

  it("logs malformed stored configuration and returns safe defaults", async () => {
    const repository = new FakeStorefrontConfigRepository();
    repository.readError = storefrontMerchandisingSchema.safeParse({}).error;
    const logger = { warn: vi.fn() };
    const service = new StorefrontConfigService(repository, logger);

    const result = await service.getPublicConfiguration(brand);

    expect(result.heroCarousel.slides).toEqual([]);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ brandId }),
      expect.stringContaining("safe defaults"),
    );
  });

  it("normalizes hero ordering and audits a valid admin update", async () => {
    const repository = new FakeStorefrontConfigRepository();
    const service = new StorefrontConfigService(repository);
    const base = createDefaultStorefrontMerchandising(defaults);
    const result = await service.updateConfiguration(principal, {
      ...base,
      heroCarousel: {
        ...base.heroCarousel,
        slides: [
          {
            alt: "Later slide",
            desktopImage: "https://images.example.test/later.jpg",
            enabled: true,
            id: "later",
            order: 8,
          },
          {
            alt: "First slide",
            desktopImage: "https://images.example.test/first.jpg",
            enabled: true,
            id: "first",
            order: 2,
          },
        ],
      },
    });

    expect(
      result.configuration.heroCarousel.slides.map(({ id, order }) => ({
        id,
        order,
      })),
    ).toEqual([
      { id: "first", order: 0 },
      { id: "later", order: 1 },
    ]);
    expect(repository.audit).toMatchObject({
      adminUserId: principal.user.id,
      brandId,
    });
  });

  it("rejects unavailable references on update", async () => {
    const repository = new FakeStorefrontConfigRepository();
    repository.referencesExistResult = false;
    const service = new StorefrontConfigService(repository);
    const configuration = createDefaultStorefrontMerchandising(defaults);

    await expect(
      service.updateConfiguration(principal, {
        ...configuration,
        featuredMerchandising: { collectionIds: [], productIds: [productId] },
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST", statusCode: 400 });
    expect(repository.configuration).toBeNull();
  });

  it("removes stale public links and unpublished featured references", async () => {
    const repository = new FakeStorefrontConfigRepository();
    const configuration = createDefaultStorefrontMerchandising(defaults);
    repository.configuration = {
      configuration: {
        ...configuration,
        featuredMerchandising: {
          collectionIds: [collectionId],
          productIds: [productId],
        },
        heroCarousel: {
          ...configuration.heroCarousel,
          slides: [
            {
              alt: "Deleted product campaign",
              ctaLabel: "View product",
              desktopImage: "https://images.example.test/deleted.jpg",
              enabled: true,
              href: "/products/deleted-product",
              id: "deleted-product",
              order: 0,
            },
          ],
        },
        promotionalBanners: [
          {
            alt: "Deleted collection campaign",
            desktopImage: "https://images.example.test/deleted-banner.jpg",
            enabled: true,
            href: "/collections/deleted-collection",
            id: "deleted-collection",
            order: 0,
            placement: "after_hero",
          },
        ],
      },
      updatedAt: new Date("2026-09-09T10:00:00.000Z"),
    };
    const service = new StorefrontConfigService(repository);

    const result = await service.getPublicConfiguration(brand);

    expect(result.heroCarousel.slides[0]).not.toHaveProperty("href");
    expect(result.heroCarousel.slides[0]).not.toHaveProperty("ctaLabel");
    expect(result.promotionalBanners[0]).not.toHaveProperty("href");
    expect(result.featuredMerchandising).toEqual({
      collectionIds: [],
      productIds: [],
    });
    const admin = await service.getAdminConfiguration(principal);
    expect(admin.configuration.heroCarousel.slides[0]).toMatchObject({
      href: "/products/deleted-product",
    });
    expect(admin.configuration.promotionalBanners[0]).toMatchObject({
      href: "/collections/deleted-collection",
    });
  });
});
