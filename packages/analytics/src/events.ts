import { z } from "zod";

export const ANALYTICS_EVENT_NAMES = {
  ADD_TO_CART: "Add To Cart",
  ADDRESS_SUBMITTED: "Address Submitted",
  CAMPAIGN_LANDING_VIEWED: "Campaign Landing Viewed",
  CART_VIEWED: "Cart Viewed",
  CHECKOUT_STARTED: "Checkout Started",
  COLLECTION_VIEWED: "Collection Viewed",
  CONTACT_SUBMITTED: "Contact Submitted",
  COUPON_APPLIED: "Coupon Applied",
  INSTAGRAM_REFERRAL_OPENED: "Instagram Referral Opened",
  ORDER_COMPLETED: "Order Completed",
  ORDER_TRACKING_VIEWED: "Order Tracking Viewed",
  PAYMENT_FAILED: "Payment Failed",
  PAYMENT_STARTED: "Payment Started",
  PRODUCT_IMAGE_VIEWED: "Product Image Viewed",
  PRODUCT_SEARCHED: "Product Searched",
  PRODUCT_SHARED: "Product Shared",
  PRODUCT_VIEWED: "Product Viewed",
  REMOVE_FROM_CART: "Remove From Cart",
  REPEAT_PURCHASE_STARTED: "Repeat Purchase Started",
  RETURN_REQUESTED: "Return Requested",
  REVIEW_SUBMITTED: "Review Submitted",
  SEARCH_RESULT_CLICKED: "Search Result Clicked",
  SHIPPING_METHOD_SELECTED: "Shipping Method Selected",
  SIZE_GUIDE_VIEWED: "Size Guide Viewed",
  STORE_VIEWED: "Store Viewed",
  VARIANT_SELECTED: "Variant Selected",
  WHATSAPP_REFERRAL_OPENED: "WhatsApp Referral Opened",
} as const;

export type AnalyticsEventName =
  (typeof ANALYTICS_EVENT_NAMES)[keyof typeof ANALYTICS_EVENT_NAMES];

export const CLIENT_ANALYTICS_EVENT_NAMES = [
  ANALYTICS_EVENT_NAMES.ADD_TO_CART,
  ANALYTICS_EVENT_NAMES.ADDRESS_SUBMITTED,
  ANALYTICS_EVENT_NAMES.CAMPAIGN_LANDING_VIEWED,
  ANALYTICS_EVENT_NAMES.CART_VIEWED,
  ANALYTICS_EVENT_NAMES.CHECKOUT_STARTED,
  ANALYTICS_EVENT_NAMES.COLLECTION_VIEWED,
  ANALYTICS_EVENT_NAMES.CONTACT_SUBMITTED,
  ANALYTICS_EVENT_NAMES.COUPON_APPLIED,
  ANALYTICS_EVENT_NAMES.INSTAGRAM_REFERRAL_OPENED,
  ANALYTICS_EVENT_NAMES.ORDER_TRACKING_VIEWED,
  ANALYTICS_EVENT_NAMES.PAYMENT_STARTED,
  ANALYTICS_EVENT_NAMES.PRODUCT_IMAGE_VIEWED,
  ANALYTICS_EVENT_NAMES.PRODUCT_SEARCHED,
  ANALYTICS_EVENT_NAMES.PRODUCT_SHARED,
  ANALYTICS_EVENT_NAMES.PRODUCT_VIEWED,
  ANALYTICS_EVENT_NAMES.REMOVE_FROM_CART,
  ANALYTICS_EVENT_NAMES.REPEAT_PURCHASE_STARTED,
  ANALYTICS_EVENT_NAMES.RETURN_REQUESTED,
  ANALYTICS_EVENT_NAMES.REVIEW_SUBMITTED,
  ANALYTICS_EVENT_NAMES.SEARCH_RESULT_CLICKED,
  ANALYTICS_EVENT_NAMES.SHIPPING_METHOD_SELECTED,
  ANALYTICS_EVENT_NAMES.SIZE_GUIDE_VIEWED,
  ANALYTICS_EVENT_NAMES.STORE_VIEWED,
  ANALYTICS_EVENT_NAMES.VARIANT_SELECTED,
  ANALYTICS_EVENT_NAMES.WHATSAPP_REFERRAL_OPENED,
] as const;

export const TRUSTED_ANALYTICS_EVENT_NAMES = [
  ANALYTICS_EVENT_NAMES.ORDER_COMPLETED,
  ANALYTICS_EVENT_NAMES.PAYMENT_FAILED,
] as const;

export type ClientAnalyticsEventName =
  (typeof CLIENT_ANALYTICS_EVENT_NAMES)[number];
export type TrustedAnalyticsEventName =
  (typeof TRUSTED_ANALYTICS_EVENT_NAMES)[number];
export type AnalyticsScalar = boolean | null | number | string;
export type AnalyticsProperties = Readonly<Record<string, AnalyticsScalar>>;

export const clientAnalyticsEventNameSchema = z.enum(
  CLIENT_ANALYTICS_EVENT_NAMES,
);
export const trustedAnalyticsEventNameSchema = z.enum(
  TRUSTED_ANALYTICS_EVENT_NAMES,
);

const entityId = z.string().regex(/^[a-f\d]{24}$/i);
const positiveCount = z.number().int().positive().max(1_000);
const relativePath = z.string().trim().regex(/^\/(?!\/)[^\s]*$/).max(500);
const shortCode = z.string().trim().min(1).max(80);
const emptyProperties = z.object({});

export const clientAnalyticsPropertySchemas = {
  [ANALYTICS_EVENT_NAMES.ADD_TO_CART]: z.object({ productId: entityId, quantity: positiveCount, variantId: entityId }),
  [ANALYTICS_EVENT_NAMES.ADDRESS_SUBMITTED]: emptyProperties,
  [ANALYTICS_EVENT_NAMES.CAMPAIGN_LANDING_VIEWED]: z.object({ campaign: shortCode, path: relativePath }),
  [ANALYTICS_EVENT_NAMES.CART_VIEWED]: z.object({ itemCount: z.number().int().nonnegative().max(1_000) }),
  [ANALYTICS_EVENT_NAMES.CHECKOUT_STARTED]: z.object({ itemCount: positiveCount }),
  [ANALYTICS_EVENT_NAMES.COLLECTION_VIEWED]: z.object({ collectionId: entityId, slug: shortCode }),
  [ANALYTICS_EVENT_NAMES.CONTACT_SUBMITTED]: emptyProperties,
  [ANALYTICS_EVENT_NAMES.COUPON_APPLIED]: z.object({ accepted: z.boolean() }),
  [ANALYTICS_EVENT_NAMES.INSTAGRAM_REFERRAL_OPENED]: z.object({ path: relativePath }),
  [ANALYTICS_EVENT_NAMES.ORDER_TRACKING_VIEWED]: emptyProperties,
  [ANALYTICS_EVENT_NAMES.PAYMENT_STARTED]: z.object({ provider: z.enum(["demo", "razorpay"]) }),
  [ANALYTICS_EVENT_NAMES.PRODUCT_IMAGE_VIEWED]: z.object({ imageIndex: z.number().int().nonnegative().max(100), productId: entityId }),
  [ANALYTICS_EVENT_NAMES.PRODUCT_SEARCHED]: z.object({ queryLength: z.number().int().nonnegative().max(500), resultCount: z.number().int().nonnegative().max(100_000) }),
  [ANALYTICS_EVENT_NAMES.PRODUCT_SHARED]: z.object({ productId: entityId }),
  [ANALYTICS_EVENT_NAMES.PRODUCT_VIEWED]: z.object({ productId: entityId, slug: shortCode }),
  [ANALYTICS_EVENT_NAMES.REMOVE_FROM_CART]: z.object({ productId: entityId, variantId: entityId }),
  [ANALYTICS_EVENT_NAMES.REPEAT_PURCHASE_STARTED]: z.object({ productId: entityId }),
  [ANALYTICS_EVENT_NAMES.RETURN_REQUESTED]: z.object({ reasonCategory: shortCode }),
  [ANALYTICS_EVENT_NAMES.REVIEW_SUBMITTED]: z.object({ productId: entityId, rating: z.number().int().min(1).max(5) }),
  [ANALYTICS_EVENT_NAMES.SEARCH_RESULT_CLICKED]: z.object({ position: positiveCount, productId: entityId }),
  [ANALYTICS_EVENT_NAMES.SHIPPING_METHOD_SELECTED]: z.object({ method: shortCode }),
  [ANALYTICS_EVENT_NAMES.SIZE_GUIDE_VIEWED]: z.object({ productId: entityId }),
  [ANALYTICS_EVENT_NAMES.STORE_VIEWED]: z.object({
    device: z.enum(["desktop", "mobile", "tablet"]).optional(),
    path: relativePath,
    source: shortCode.optional(),
  }),
  [ANALYTICS_EVENT_NAMES.VARIANT_SELECTED]: z.object({ productId: entityId, variantId: entityId }),
  [ANALYTICS_EVENT_NAMES.WHATSAPP_REFERRAL_OPENED]: z.object({ path: relativePath }),
} as const satisfies Record<ClientAnalyticsEventName, z.ZodObject<z.ZodRawShape>>;

const trustedOrderProperties = z.object({
  currency: z.literal("INR"),
  discountPaise: z.number().int().nonnegative(),
  itemCount: positiveCount,
  orderId: entityId,
  orderNumber: shortCode,
  shippingPaise: z.number().int().nonnegative(),
  subtotalPaise: z.number().int().nonnegative(),
  taxPaise: z.number().int().nonnegative(),
  totalPaise: z.number().int().nonnegative(),
});

export const trustedAnalyticsPropertySchemas = {
  [ANALYTICS_EVENT_NAMES.ORDER_COMPLETED]: trustedOrderProperties,
  [ANALYTICS_EVENT_NAMES.PAYMENT_FAILED]: trustedOrderProperties.extend({
    paymentStatus: z.enum(["cancelled", "failed"]),
  }),
} as const satisfies Record<TrustedAnalyticsEventName, z.ZodObject<z.ZodRawShape>>;

export type ClientAnalyticsProperties<TName extends ClientAnalyticsEventName> =
  z.infer<(typeof clientAnalyticsPropertySchemas)[TName]>;
export type TrustedAnalyticsProperties<TName extends TrustedAnalyticsEventName> =
  z.infer<(typeof trustedAnalyticsPropertySchemas)[TName]>;

export function sanitizeClientAnalyticsProperties<TName extends ClientAnalyticsEventName>(
  name: TName,
  properties: unknown,
): ClientAnalyticsProperties<TName> {
  return clientAnalyticsPropertySchemas[name].parse(properties) as ClientAnalyticsProperties<TName>;
}

export function sanitizeTrustedAnalyticsProperties<TName extends TrustedAnalyticsEventName>(
  name: TName,
  properties: unknown,
): TrustedAnalyticsProperties<TName> {
  return trustedAnalyticsPropertySchemas[name].parse(properties) as TrustedAnalyticsProperties<TName>;
}
