import { z } from "zod";

import { productCategorySchema } from "./catalogue.js";
import { moneyPaiseSchema } from "./money.js";
import { productStatusSchema } from "./statuses.js";

const entityIdSchema = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid entity ID.");
const slugSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .transform((value) => value.toLowerCase())
  .pipe(
    z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be URL-safe."),
  );
const optionalText = (maximum: number) =>
  z.string().trim().min(1).max(maximum).optional();
const stringListSchema = z.array(z.string().trim().min(1).max(80)).max(20);
const positiveQueryInteger = (defaultValue: number, maximum: number) =>
  z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().positive().max(maximum))
    .default(defaultValue);
const optionalQueryText = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().min(1).max(120).optional(),
);

export const adminCatalogueEntityParamsSchema = z
  .object({ entityId: entityIdSchema })
  .strict();
export type AdminCatalogueEntityParams = z.infer<
  typeof adminCatalogueEntityParamsSchema
>;

export const adminCatalogueListQuerySchema = z
  .object({
    page: positiveQueryInteger(1, 10_000),
    pageSize: positiveQueryInteger(12, 50),
    q: optionalQueryText,
    status: z.preprocess(
      (value) => (value === "" ? undefined : value),
      productStatusSchema.optional(),
    ),
  })
  .strict();
export type AdminCatalogueListQuery = z.infer<
  typeof adminCatalogueListQuerySchema
>;

export const adminSeoInputSchema = z
  .object({
    description: optionalText(320),
    title: optionalText(160),
  })
  .strict();

export const adminProductMediaInputSchema = z
  .object({
    alt: z.string().trim().min(1).max(180),
    url: z.url().max(2_048),
  })
  .strict();

export const adminProductVariantInputSchema = z
  .object({
    colour: z.string().trim().min(1).max(80),
    compareAtPricePaise: moneyPaiseSchema.optional(),
    finish: z.string().trim().min(1).max(80),
    isActive: z.boolean(),
    material: z.string().trim().min(1).max(120),
    pricePaise: moneyPaiseSchema,
    size: optionalText(80),
    sku: z
      .string()
      .trim()
      .transform((value) => value.toUpperCase())
      .pipe(
        z
          .string()
          .min(3)
          .max(64)
          .regex(/^[A-Z0-9][A-Z0-9_-]*$/, "SKU must use letters, numbers, dashes or underscores."),
      ),
    title: z.string().trim().min(1).max(120),
    variantId: entityIdSchema.optional(),
    weightGrams: z.number().finite().nonnegative().max(100_000),
  })
  .strict()
  .superRefine((variant, context) => {
    if (
      variant.compareAtPricePaise !== undefined &&
      variant.compareAtPricePaise < variant.pricePaise
    ) {
      context.addIssue({
        code: "custom",
        message: "Compare-at price cannot be below price.",
        path: ["compareAtPricePaise"],
      });
    }
  });

export const adminProductInputSchema = z
  .object({
    badges: stringListSchema,
    category: productCategorySchema,
    collectionIds: z.array(entityIdSchema).max(20),
    description: z.string().trim().min(1).max(20_000),
    isFeatured: z.boolean(),
    media: z.array(adminProductMediaInputSchema).max(12),
    name: z.string().trim().min(1).max(180),
    seo: adminSeoInputSchema,
    shortDescription: z.string().trim().min(1).max(500),
    slug: slugSchema,
    tags: stringListSchema,
    variants: z.array(adminProductVariantInputSchema).max(40),
  })
  .strict()
  .superRefine((product, context) => {
    const skus = product.variants.map((variant) => variant.sku);
    if (new Set(skus).size !== skus.length) {
      context.addIssue({
        code: "custom",
        message: "Variant SKUs must be unique within the product.",
        path: ["variants"],
      });
    }
    const variantIds = product.variants.flatMap((variant) =>
      variant.variantId === undefined ? [] : [variant.variantId],
    );
    if (new Set(variantIds).size !== variantIds.length) {
      context.addIssue({
        code: "custom",
        message: "Variant IDs must be unique within the product.",
        path: ["variants"],
      });
    }
  });
export type AdminProductInput = z.infer<typeof adminProductInputSchema>;

export const adminCollectionInputSchema = z
  .object({
    description: z.string().trim().min(1).max(10_000),
    heroImageUrl: z.url().max(2_048).optional(),
    isFeatured: z.boolean(),
    name: z.string().trim().min(1).max(180),
    seo: adminSeoInputSchema,
    slug: slugSchema,
    sortOrder: z.number().int().nonnegative().max(100_000),
  })
  .strict();
export type AdminCollectionInput = z.infer<typeof adminCollectionInputSchema>;

export const adminLifecycleInputSchema = z
  .object({ targetStatus: productStatusSchema })
  .strict();
export type AdminLifecycleInput = z.infer<typeof adminLifecycleInputSchema>;

export const ADMIN_CATALOGUE_AUDIT_ACTIONS = [
  "created",
  "duplicated",
  "lifecycle_changed",
  "updated",
] as const;
export const adminCatalogueAuditActionSchema = z.enum(
  ADMIN_CATALOGUE_AUDIT_ACTIONS,
);
export const adminCatalogueAuditEntrySchema = z
  .object({
    action: adminCatalogueAuditActionSchema,
    actorName: z.string().min(1),
    auditId: entityIdSchema,
    changeSummary: z.array(z.string().min(1)).max(30),
    createdAt: z.iso.datetime(),
    fromStatus: productStatusSchema.optional(),
    toStatus: productStatusSchema.optional(),
  })
  .strict();
export type AdminCatalogueAuditEntry = z.infer<
  typeof adminCatalogueAuditEntrySchema
>;

export const adminCollectionSummarySchema = z
  .object({
    collectionId: entityIdSchema,
    isFeatured: z.boolean(),
    name: z.string().min(1),
    productCount: z.number().int().nonnegative(),
    slug: slugSchema,
    sortOrder: z.number().int().nonnegative(),
    status: productStatusSchema,
    updatedAt: z.iso.datetime(),
  })
  .strict();
export const adminCollectionViewSchema = adminCollectionSummarySchema
  .omit({ productCount: true })
  .extend({
    auditTrail: z.array(adminCatalogueAuditEntrySchema),
    description: z.string().min(1),
    heroImageUrl: z.url().optional(),
    seo: adminSeoInputSchema,
  })
  .strict();
export type AdminCollectionView = z.infer<typeof adminCollectionViewSchema>;

export const adminProductSummarySchema = z
  .object({
    category: productCategorySchema,
    mediaUrl: z.url().optional(),
    name: z.string().min(1),
    productId: entityIdSchema,
    slug: slugSchema,
    status: productStatusSchema,
    updatedAt: z.iso.datetime(),
    variantCount: z.number().int().nonnegative(),
  })
  .strict();
export const adminProductViewSchema = z
  .object({
    auditTrail: z.array(adminCatalogueAuditEntrySchema),
    badges: stringListSchema,
    category: productCategorySchema,
    collectionIds: z.array(entityIdSchema),
    description: z.string().min(1),
    isFeatured: z.boolean(),
    media: z.array(adminProductMediaInputSchema),
    name: z.string().min(1),
    productId: entityIdSchema,
    publishedAt: z.iso.datetime().optional(),
    seo: adminSeoInputSchema,
    shortDescription: z.string().min(1),
    slug: slugSchema,
    status: productStatusSchema,
    tags: stringListSchema,
    updatedAt: z.iso.datetime(),
    variants: z.array(adminProductVariantInputSchema.required({ variantId: true })),
  })
  .strict();
export type AdminProductView = z.infer<typeof adminProductViewSchema>;

export const adminCollectionListSchema = z
  .object({
    items: z.array(adminCollectionSummarySchema),
    pagination: z.object({
      page: z.number().int().positive(),
      pageSize: z.number().int().positive(),
      totalItems: z.number().int().nonnegative(),
      totalPages: z.number().int().nonnegative(),
    }),
  })
  .strict();
export const adminProductListSchema = z
  .object({
    items: z.array(adminProductSummarySchema),
    pagination: adminCollectionListSchema.shape.pagination,
  })
  .strict();
export type AdminCollectionList = z.infer<typeof adminCollectionListSchema>;
export type AdminProductList = z.infer<typeof adminProductListSchema>;

export const adminCollectionOptionsSchema = z.array(
  adminCollectionSummarySchema.pick({ collectionId: true, name: true, status: true }),
);
export type AdminCollectionOptions = z.infer<typeof adminCollectionOptionsSchema>;
