import {
  MAXIMUM_HERO_SLIDES,
  STOREFRONT_BANNER_PLACEMENTS,
  STOREFRONT_HOME_SECTION_IDS,
  STOREFRONT_POPUP_FREQUENCIES,
  STOREFRONT_STORE_MODES,
} from "@jewellery/config";
import mongoose, { type InferSchemaType, type Model } from "mongoose";

import { baseSchemaOptions, requiredString } from "./schema-helpers.js";

const { model, models, Schema } = mongoose;
const optionalString = { default: null, trim: true, type: String } as const;
const orderField = { max: 999, min: 0, required: true, type: Number } as const;

const heroSlideSchema = new Schema(
  {
    alt: requiredString,
    ctaLabel: optionalString,
    description: optionalString,
    desktopImage: requiredString,
    enabled: { required: true, type: Boolean },
    eyebrow: optionalString,
    heading: optionalString,
    href: optionalString,
    id: requiredString,
    mobileImage: optionalString,
    order: orderField,
    secondaryCtaLabel: optionalString,
    secondaryHref: optionalString,
  },
  { _id: false, strict: "throw" },
);

const heroCarouselSchema = new Schema(
  {
    autoplay: { required: true, type: Boolean },
    enabled: { required: true, type: Boolean },
    intervalMs: { max: 30_000, min: 5_000, required: true, type: Number },
    slides: {
      default: () => [],
      type: [heroSlideSchema],
      validate: {
        message: `Hero carousel supports at most ${MAXIMUM_HERO_SLIDES} slides.`,
        validator: (slides: readonly unknown[]) =>
          slides.length <= MAXIMUM_HERO_SLIDES,
      },
    },
  },
  { _id: false, strict: "throw" },
);

const announcementBarSchema = new Schema(
  {
    enabled: { required: true, type: Boolean },
    href: optionalString,
    scrolling: { required: true, type: Boolean },
    speedSeconds: { max: 120, min: 5, required: true, type: Number },
    text: requiredString,
  },
  { _id: false, strict: "throw" },
);

const promoPopupSchema = new Schema(
  {
    alt: optionalString,
    delayMs: { max: 60_000, min: 0, required: true, type: Number },
    enabled: { required: true, type: Boolean },
    frequency: {
      enum: STOREFRONT_POPUP_FREQUENCIES,
      required: true,
      type: String,
    },
    href: optionalString,
    image: optionalString,
  },
  { _id: false, strict: "throw" },
);

const homepageSectionSchema = new Schema(
  {
    enabled: { required: true, type: Boolean },
    id: { enum: STOREFRONT_HOME_SECTION_IDS, required: true, type: String },
    order: orderField,
  },
  { _id: false, strict: "throw" },
);

const promotionalBannerSchema = new Schema(
  {
    alt: requiredString,
    desktopImage: requiredString,
    enabled: { required: true, type: Boolean },
    href: optionalString,
    id: requiredString,
    mobileImage: optionalString,
    order: orderField,
    placement: {
      enum: STOREFRONT_BANNER_PLACEMENTS,
      required: true,
      type: String,
    },
  },
  { _id: false, strict: "throw" },
);

const floatingContactSchema = new Schema(
  {
    contact: requiredString,
    defaultMessage: optionalString,
    enabled: { required: true, type: Boolean },
    type: {
      enum: ["email", "phone", "whatsapp"],
      required: true,
      type: String,
    },
  },
  { _id: false, strict: "throw" },
);

const storeNoticeSchema = new Schema(
  {
    enabled: { required: true, type: Boolean },
    message: { default: "", trim: true, type: String },
  },
  { _id: false, strict: "throw" },
);

export const storefrontConfigSchema = new Schema(
  {
    announcementBar: { required: true, type: announcementBarSchema },
    brandId: {
      ref: "Brand",
      required: true,
      type: Schema.Types.ObjectId,
    },
    featuredMerchandising: {
      required: true,
      type: new Schema(
        {
          collectionIds: {
            default: () => [],
            ref: "Collection",
            type: [Schema.Types.ObjectId],
          },
          productIds: {
            default: () => [],
            ref: "Product",
            type: [Schema.Types.ObjectId],
          },
        },
        { _id: false, strict: "throw" },
      ),
    },
    floatingContact: { required: true, type: floatingContactSchema },
    heroCarousel: { required: true, type: heroCarouselSchema },
    homepageSections: {
      default: () => [],
      required: true,
      type: [homepageSectionSchema],
    },
    promoPopup: { required: true, type: promoPopupSchema },
    promotionalBanners: {
      default: () => [],
      required: true,
      type: [promotionalBannerSchema],
    },
    storeMode: {
      enum: STOREFRONT_STORE_MODES,
      required: true,
      type: String,
    },
    storeNotice: { required: true, type: storeNoticeSchema },
    version: { default: 1, enum: [1], type: Number },
  },
  baseSchemaOptions,
);

storefrontConfigSchema.pre("validate", function validateStableIds() {
  const slideIds = this.heroCarousel.slides.map((slide) => slide.id);
  const bannerIds = this.promotionalBanners.map((banner) => banner.id);
  const sectionIds = this.homepageSections.map((section) => section.id);

  if (new Set(slideIds).size !== slideIds.length) {
    this.invalidate("heroCarousel.slides", "Hero slide IDs must be unique.");
  }
  if (new Set(bannerIds).size !== bannerIds.length) {
    this.invalidate(
      "promotionalBanners",
      "Promotional banner IDs must be unique.",
    );
  }
  if (new Set(sectionIds).size !== sectionIds.length) {
    this.invalidate("homepageSections", "Homepage section IDs must be unique.");
  }
});

storefrontConfigSchema.index(
  { brandId: 1 },
  { name: "storefront_config_brand_unique", unique: true },
);

export type StorefrontConfigRecord = InferSchemaType<
  typeof storefrontConfigSchema
>;
export const StorefrontConfigModel =
  (models.StorefrontConfig as Model<StorefrontConfigRecord> | undefined) ??
  model<StorefrontConfigRecord>("StorefrontConfig", storefrontConfigSchema);
