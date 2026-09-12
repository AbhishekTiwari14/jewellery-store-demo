import {
  adminStorefrontConfigSchema,
  createDefaultStorefrontMerchandising,
  type BrandConfig,
} from "@jewellery/config";
import {
  ERROR_CODES,
  publicProductListSchema,
  type AdminSessionView,
} from "@jewellery/contracts";
import { Types } from "mongoose";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { createApp } from "../app.js";
import type { ApiEnvironment } from "../config/env.js";
import { AppError } from "../errors/app-error.js";
import { createLogger } from "../lib/logger.js";
import type {
  AdminAuthenticatedPrincipal,
  AdminAuthServicePort,
} from "../services/admin-auth-service.js";
import type { StorefrontConfigServicePort } from "../services/storefront-config-service.js";
import type { PublicCatalogueServicePort } from "../services/catalogue-service.js";

const brandId = new Types.ObjectId().toString();
const userId = new Types.ObjectId().toString();
const environment: ApiEnvironment = {
  corsAllowedOrigins: ["https://admin.example.test"],
  demoMode: false,
  logLevel: "silent",
  mongodbUri: "mongodb://127.0.0.1:27017/storefront-config-route-test",
  nodeEnvironment: "test",
  orderAccessTokenSecret: "test-order-access-secret-with-at-least-32-characters",
  paymentMode: "demo",
  port: 4000,
  rateLimitMax: 1_000,
  rateLimitWindowMs: 60_000,
  storefrontUrl: "https://store.example.test",
  trustProxyHops: 0,
};
const brand: BrandConfig = {
  brandId,
  contact: { email: "care@example.test", phone: "+919000000001" },
  content: {
    announcement: { enabled: true, text: "Insured delivery." },
    collections: { body: "Body", eyebrow: "Edit", heading: "Collections" },
    footerDescription: "Considered jewellery.",
    hero: {
      body: "Body",
      eyebrow: "Atelier",
      heading: "Jewellery",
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
const configuration = createDefaultStorefrontMerchandising({
  announcement: brand.content.announcement,
  contact: brand.contact,
});
const adminConfiguration = adminStorefrontConfigSchema.parse({
  brandId,
  configuration,
  updatedAt: null,
  version: 1,
});
const sessionView: AdminSessionView = {
  brand: { id: brandId, name: brand.name },
  expiresAt: "2026-09-30T00:00:00.000Z",
  permissions: ["marketing.manage"],
  user: {
    email: "owner@example.test",
    id: userId,
    name: "Owner",
    role: "owner",
  },
};
const principal: AdminAuthenticatedPrincipal = {
  brandId,
  brandName: brand.name,
  expiresAt: new Date(sessionView.expiresAt),
  permissions: sessionView.permissions,
  sessionId: new Types.ObjectId().toString(),
  user: sessionView.user,
};

function auth(
  authorized = true,
  role: AdminSessionView["user"]["role"] = sessionView.user.role,
): AdminAuthServicePort {
  const authenticatedPrincipal = {
    ...principal,
    user: { ...principal.user, role },
  };
  return {
    authenticate: async () => {
      if (!authorized) {
        throw new AppError({
          code: ERROR_CODES.UNAUTHORIZED,
          message: "Admin authentication is required.",
          statusCode: 401,
        });
      }
      return authenticatedPrincipal;
    },
    auditForbidden: async () => undefined,
    login: async () => ({ opaqueToken: "a".repeat(43), session: sessionView }),
    logout: async () => undefined,
    revokeOtherSessions: async () => 0,
    rotate: async () => ({ opaqueToken: "b".repeat(43), session: sessionView }),
    toSessionView: () => sessionView,
  };
}

function service(): StorefrontConfigServicePort {
  return {
    getAdminConfiguration: vi.fn().mockResolvedValue(adminConfiguration),
    getPublicConfiguration: vi.fn().mockResolvedValue(configuration),
    updateConfiguration: vi.fn().mockResolvedValue({
      ...adminConfiguration,
      updatedAt: "2026-09-09T10:00:00.000Z",
    }),
  };
}

function app(
  storefrontService: StorefrontConfigServicePort,
  authorized = true,
  role: AdminSessionView["user"]["role"] = sessionView.user.role,
  catalogueService?: PublicCatalogueServicePort,
) {
  return createApp(environment, {
    adminAuthService: auth(authorized, role),
    databaseReadinessProbe: () => true,
    loadBrandConfig: async () => brand,
    loadStorefrontMerchandising: (publicBrand) =>
      storefrontService.getPublicConfiguration(publicBrand),
    logger: createLogger(environment),
    ...(catalogueService === undefined ? {} : { catalogueService }),
    storefrontConfigService: storefrontService,
  });
}

describe("storefront configuration routes", () => {
  it("returns a normalized public response without private metadata", async () => {
    const response = await request(app(service()))
      .get("/api/v1/brand-config")
      .expect(200);

    expect(response.headers["cache-control"]).toContain("max-age=60");
    expect(response.body.data.merchandising.heroCarousel.intervalMs).toBe(6_000);
    expect(response.body.data.merchandising).not.toHaveProperty("brandId");
    expect(response.body.data.merchandising).not.toHaveProperty("updatedAt");
  });

  it("returns the complete private configuration to an authorized admin", async () => {
    const response = await request(app(service()))
      .get("/api/v1/admin/storefront-config")
      .expect(200);

    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.body.data).toEqual(adminConfiguration);
  });

  it("accepts a valid admin update", async () => {
    const storefrontService = service();
    await request(app(storefrontService))
      .put("/api/v1/admin/storefront-config")
      .send(configuration)
      .expect(200);

    expect(storefrontService.updateConfiguration).toHaveBeenCalledWith(
      expect.objectContaining({ brandId }),
      configuration,
    );
  });

  it("rejects unauthorized and malformed updates before the service", async () => {
    const unauthorizedService = service();
    await request(app(unauthorizedService, false))
      .put("/api/v1/admin/storefront-config")
      .send(configuration)
      .expect(401);
    expect(unauthorizedService.updateConfiguration).not.toHaveBeenCalled();

    const malformedService = service();
    const response = await request(app(malformedService))
      .put("/api/v1/admin/storefront-config")
      .send({ ...configuration, storeMode: "unknown" })
      .expect(400);
    expect(response.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    expect(malformedService.updateConfiguration).not.toHaveBeenCalled();
  });

  it("forbids an authenticated admin without marketing permission", async () => {
    const storefrontService = service();

    await request(app(storefrontService, true, "viewer"))
      .put("/api/v1/admin/storefront-config")
      .send(configuration)
      .expect(403);

    expect(storefrontService.updateConfiguration).not.toHaveBeenCalled();
  });

  it("serves validated public product cards to a marketing-authorized picker", async () => {
    const listProducts = vi.fn().mockResolvedValue(publicProductListSchema.parse({
      facets: { categories: [], colours: [], materials: [], priceRange: null },
      items: [],
      pagination: { page: 1, pageSize: 48, totalItems: 0, totalPages: 0 },
    }));
    const catalogueService: PublicCatalogueServicePort = {
      getCollection: async () => { throw new Error("Not used by this route."); },
      getProduct: async () => { throw new Error("Not used by this route."); },
      listCollections: async () => ({ items: [] }),
      listProducts,
    };
    const route = "/api/v1/admin/storefront-config/featured-products?q=ring&pageSize=48";
    const response = await request(app(service(), true, "marketing", catalogueService)).get(route).expect(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(listProducts).toHaveBeenCalledWith(expect.objectContaining({ q: "ring" }), { allowDisabledSearch: true });
    await request(app(service(), true, "viewer", catalogueService)).get(route).expect(403);
    await request(app(service(), false, "marketing", catalogueService)).get(route).expect(401);
    await request(app(service(), true, "marketing", catalogueService)).get("/api/v1/admin/storefront-config/featured-products?q=ring&unknown=true").expect(400);
  });
});
