import {
  adminStorefrontConfigSchema,
  normalizeStorefrontMerchandising,
  publicStorefrontMerchandisingSchema,
  type AdminStorefrontConfig,
  type BrandConfig,
  type HeroSlideConfiguration,
  type PublicStorefrontMerchandising,
  type StorefrontMerchandising,
} from "@jewellery/config";
import { ERROR_CODES } from "@jewellery/contracts";
import type { Logger } from "pino";
import { ZodError } from "zod";

import { AppError } from "../errors/app-error.js";
import {
  StorefrontConfigRepository,
  type StorefrontConfigRepositoryPort,
  type StorefrontReferenceState,
} from "../repositories/storefront-config-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import { roleHasPermission } from "./admin-permissions.js";

export type PublicStorefrontMerchandisingLoader = (
  brand: BrandConfig,
) => Promise<PublicStorefrontMerchandising>;

export interface StorefrontConfigServicePort {
  getAdminConfiguration(
    principal: AdminAuthenticatedPrincipal,
  ): Promise<AdminStorefrontConfig>;
  getPublicConfiguration(
    brand: BrandConfig,
  ): Promise<PublicStorefrontMerchandising>;
  updateConfiguration(
    principal: AdminAuthenticatedPrincipal,
    configuration: StorefrontMerchandising,
  ): Promise<AdminStorefrontConfig>;
}

function defaultsFromBrand(brand: BrandConfig) {
  return {
    announcement: brand.content.announcement,
    contact: {
      email: brand.contact.email,
      phone: brand.contact.phone,
      ...(brand.contact.whatsappPhone === undefined
        ? {}
        : { whatsappPhone: brand.contact.whatsappPhone }),
    },
  };
}

function destinationAvailable(
  href: string | undefined,
  references: StorefrontReferenceState,
): boolean {
  if (href === undefined) return true;
  const match = /^\/(collections|products)\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(
    href,
  );
  if (match === null || match[2] === undefined) return true;
  return match[1] === "collections"
    ? references.collectionSlugs.has(match[2])
    : references.productSlugs.has(match[2]);
}

function publicHeroSlide(
  slide: HeroSlideConfiguration,
  references: StorefrontReferenceState,
): HeroSlideConfiguration {
  const primarySafe = destinationAvailable(slide.href, references);
  const secondarySafe = destinationAvailable(slide.secondaryHref, references);
  const primary = primarySafe
    ? slide
    : (({ ctaLabel: _ctaLabel, href: _href, ...withoutDestination }) =>
        withoutDestination)(slide);
  if (secondarySafe && primarySafe) return primary;
  const {
    secondaryCtaLabel: _secondaryCtaLabel,
    secondaryHref: _secondaryHref,
    ...withoutSecondaryDestination
  } = primary;
  return withoutSecondaryDestination;
}

function sanitizePublicConfiguration(
  configuration: StorefrontMerchandising,
  references: StorefrontReferenceState,
): PublicStorefrontMerchandising {
  const announcementBar = destinationAvailable(
    configuration.announcementBar.href,
    references,
  )
    ? configuration.announcementBar
    : (({ href: _href, ...announcement }) => announcement)(
        configuration.announcementBar,
      );
  const promoPopup = destinationAvailable(
    configuration.promoPopup.href,
    references,
  )
    ? configuration.promoPopup
    : (({ href: _href, ...popup }) => popup)(configuration.promoPopup);

  return publicStorefrontMerchandisingSchema.parse({
    ...configuration,
    announcementBar,
    featuredMerchandising: {
      collectionIds: configuration.featuredMerchandising.collectionIds.filter(
        (id) => references.collectionIds.has(id),
      ),
      productIds: configuration.featuredMerchandising.productIds.filter((id) =>
        references.productIds.has(id),
      ),
    },
    heroCarousel: {
      ...configuration.heroCarousel,
      slides: configuration.heroCarousel.slides.map((slide) =>
        publicHeroSlide(slide, references),
      ),
    },
    promoPopup,
    promotionalBanners: configuration.promotionalBanners.map((banner) =>
      destinationAvailable(banner.href, references)
        ? banner
        : (({ href: _href, ...withoutDestination }) => withoutDestination)(
            banner,
          ),
    ),
  });
}

export class StorefrontConfigService implements StorefrontConfigServicePort {
  public constructor(
    private readonly repository: StorefrontConfigRepositoryPort =
      new StorefrontConfigRepository(),
    private readonly logger?: Pick<Logger, "warn">,
  ) {}

  private async findStoredConfiguration(
    brandId: string,
  ): Promise<Awaited<ReturnType<StorefrontConfigRepositoryPort["findByBrandId"]>>> {
    try {
      return await this.repository.findByBrandId(brandId);
    } catch (error: unknown) {
      if (!(error instanceof ZodError)) throw error;
      this.logger?.warn(
        { brandId, issues: error.issues },
        "Invalid stored storefront configuration was replaced with safe defaults.",
      );
      return null;
    }
  }

  public async getPublicConfiguration(
    brand: BrandConfig,
  ): Promise<PublicStorefrontMerchandising> {
    const stored = await this.findStoredConfiguration(brand.brandId);
    const configuration = normalizeStorefrontMerchandising(
      stored?.configuration,
      defaultsFromBrand(brand),
    );
    if (stored === null) {
      return publicStorefrontMerchandisingSchema.parse(configuration);
    }

    const references = await this.repository.findPublicReferences(
      brand.brandId,
      configuration,
    );
    return sanitizePublicConfiguration(configuration, references);
  }

  public async getAdminConfiguration(
    principal: AdminAuthenticatedPrincipal,
  ): Promise<AdminStorefrontConfig> {
    const defaults = await this.repository.findBrandDefaults(principal.brandId);
    if (defaults === null) throw this.brandNotFound();
    const stored = await this.findStoredConfiguration(principal.brandId);

    return adminStorefrontConfigSchema.parse({
      brandId: principal.brandId,
      configuration: normalizeStorefrontMerchandising(
        stored?.configuration,
        defaults,
      ),
      updatedAt: stored?.updatedAt.toISOString() ?? null,
      version: 1,
    });
  }

  public async updateConfiguration(
    principal: AdminAuthenticatedPrincipal,
    configuration: StorefrontMerchandising,
  ): Promise<AdminStorefrontConfig> {
    const defaults = await this.repository.findBrandDefaults(principal.brandId);
    if (defaults === null) throw this.brandNotFound();
    const existing = await this.findStoredConfiguration(principal.brandId);
    const previousMode = existing?.configuration.storeMode ?? "normal";
    if (configuration.storeMode !== previousMode && !roleHasPermission(principal.user.role, "brand.manage")) {
      throw new AppError({
        code: ERROR_CODES.FORBIDDEN,
        message: "Only an owner may change the store mode.",
        statusCode: 403,
      });
    }
    const normalized = normalizeStorefrontMerchandising(
      configuration,
      defaults,
    );
    if (!(await this.repository.referencesExist(principal.brandId, normalized))) {
      throw new AppError({
        code: ERROR_CODES.BAD_REQUEST,
        message:
          "Storefront configuration references an unavailable product or collection.",
        statusCode: 400,
      });
    }

    const stored = await this.repository.upsert(principal.brandId, normalized);
    await this.repository.appendUpdateAudit({
      adminUserId: principal.user.id,
      brandId: principal.brandId,
      name: principal.user.name,
    });

    return adminStorefrontConfigSchema.parse({
      brandId: principal.brandId,
      configuration: stored.configuration,
      updatedAt: stored.updatedAt.toISOString(),
      version: 1,
    });
  }

  private brandNotFound(): AppError {
    return new AppError({
      code: ERROR_CODES.NOT_FOUND,
      message: "Brand settings were not found.",
      statusCode: 404,
    });
  }
}
