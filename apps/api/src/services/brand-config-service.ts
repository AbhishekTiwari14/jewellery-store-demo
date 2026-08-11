import {
  publicBrandConfigSchema,
  type BrandConfig,
} from "@jewellery/config";
import { ERROR_CODES } from "@jewellery/contracts";

import { AppError } from "../errors/app-error.js";
import {
  BrandConfigRepository,
  type BrandConfigRepositoryPort,
} from "../repositories/brand-config-repository.js";

export type PublicBrandConfigLoader = () => Promise<BrandConfig>;

export class BrandConfigService {
  private readonly repository: BrandConfigRepositoryPort;

  public constructor(
    repository: BrandConfigRepositoryPort = new BrandConfigRepository(),
  ) {
    this.repository = repository;
  }

  public async getPublicBrandConfig(): Promise<BrandConfig> {
    const brand = await this.repository.findActiveBrand();

    if (brand === null) {
      throw new AppError({
        code: ERROR_CODES.SERVICE_UNAVAILABLE,
        message: "Storefront configuration is not available.",
        statusCode: 503,
      });
    }

    return publicBrandConfigSchema.parse({
      brandId: brand._id.toString(),
      contact: {
        email: brand.contact.email,
        ...(brand.contact.facebookUrl == null ? {} : { facebookUrl: brand.contact.facebookUrl }),
        phone: brand.contact.phone,
        ...(brand.contact.instagramUrl === null ||
        brand.contact.instagramUrl === undefined
          ? {}
          : { instagramUrl: brand.contact.instagramUrl }),
        ...(brand.contact.pinterestUrl == null ? {} : { pinterestUrl: brand.contact.pinterestUrl }),
        ...(brand.contact.whatsappPhone === null ||
        brand.contact.whatsappPhone === undefined
          ? {}
          : { whatsappPhone: brand.contact.whatsappPhone }),
        ...(brand.contact.youtubeUrl == null ? {} : { youtubeUrl: brand.contact.youtubeUrl }),
      },
      content: brand.toObject().content,
      currency: brand.currency,
      features: {
        analyticsEnabled: brand.features.analyticsEnabled,
        discountCodesEnabled: brand.features.discountCodesEnabled,
        orderTrackingEnabled: brand.features.orderTrackingEnabled,
        searchEnabled: brand.features.searchEnabled,
      },
      locale: brand.locale,
      name: brand.name,
      seo: brand.seo === null || brand.seo === undefined
        ? { description: brand.content.hero.body, title: brand.name }
        : {
            description: brand.seo.description,
            ...(brand.seo.ogImageUrl === null || brand.seo.ogImageUrl === undefined
              ? {}
              : { ogImageUrl: brand.seo.ogImageUrl }),
            title: brand.seo.title,
          },
      theme: {
        accentColour: brand.theme.accentColour,
        backgroundColour: brand.theme.backgroundColour,
        bodyFontFamily: brand.theme.bodyFontFamily,
        headingFontFamily: brand.theme.headingFontFamily,
        primaryColour: brand.theme.primaryColour,
        secondaryColour: brand.theme.secondaryColour,
        textColour: brand.theme.textColour,
      },
      timezone: brand.timezone,
      ...(brand.faviconUrl === null || brand.faviconUrl === undefined
        ? {}
        : { faviconUrl: brand.faviconUrl }),
      ...(brand.legalName === null || brand.legalName === undefined
        ? {}
        : { legalName: brand.legalName }),
      ...(brand.logoUrl === null || brand.logoUrl === undefined
        ? {}
        : { logoUrl: brand.logoUrl }),
      ...(brand.tagline === null || brand.tagline === undefined
        ? {}
        : { tagline: brand.tagline }),
    });
  }
}
