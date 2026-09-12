import { z } from "zod";

import { moneyPaiseSchema } from "./money.js";

export const PRODUCT_CATEGORIES = [
  "bracelets",
  "earrings",
  "necklaces",
  "rings",
] as const;
export const productCategorySchema = z.enum(PRODUCT_CATEGORIES);
export type ProductCategory = z.infer<typeof productCategorySchema>;

export const PRODUCT_SORT_OPTIONS = [
  "featured",
  "relevance",
  "newest",
  "price-asc",
  "price-desc",
  "name-asc",
] as const;
export const productSortSchema = z.enum(PRODUCT_SORT_OPTIONS);
export type ProductSort = z.infer<typeof productSortSchema>;

export const productAvailabilitySchema = z.enum(["in_stock", "out_of_stock"]);
export type ProductAvailability = z.infer<typeof productAvailabilitySchema>;

export const publicCollectionSummarySchema = z
  .object({
    collectionId: z.string().min(1),
    description: z.string().min(1),
    heroImageUrl: z.url().optional(),
    isFeatured: z.boolean(),
    name: z.string().min(1),
    productCount: z.number().int().nonnegative(),
    slug: z.string().min(1),
  })
  .strict();
export type PublicCollectionSummary = z.infer<
  typeof publicCollectionSummarySchema
>;

export const publicCollectionDetailSchema = publicCollectionSummarySchema
  .extend({
    seo: z
      .object({
        description: z.string().min(1).optional(),
        title: z.string().min(1).optional(),
      })
      .strict(),
  })
  .strict();
export type PublicCollectionDetail = z.infer<
  typeof publicCollectionDetailSchema
>;

export const publicProductMediaSchema = z
  .object({
    alt: z.string().min(1),
    url: z.url(),
  })
  .strict();
export type PublicProductMedia = z.infer<typeof publicProductMediaSchema>;

const publicProductPriceSchema = z
  .object({
    maxPricePaise: moneyPaiseSchema,
    minCompareAtPricePaise: moneyPaiseSchema.optional(),
    minPricePaise: moneyPaiseSchema,
  })
  .strict();

export const publicProductCardSchema = z
  .object({
    availability: productAvailabilitySchema,
    badges: z.array(z.string().min(1)),
    category: productCategorySchema,
    media: publicProductMediaSchema,
    name: z.string().min(1),
    price: publicProductPriceSchema,
    productId: z.string().min(1),
    publishedAt: z.iso.datetime(),
    shortDescription: z.string().min(1),
    slug: z.string().min(1),
  })
  .strict();
export type PublicProductCard = z.infer<typeof publicProductCardSchema>;

export const publicProductVariantSchema = z
  .object({
    availability: productAvailabilitySchema,
    colour: z.string().min(1),
    compareAtPricePaise: moneyPaiseSchema.optional(),
    finish: z.string().min(1),
    material: z.string().min(1),
    pricePaise: moneyPaiseSchema,
    size: z.string().min(1).optional(),
    title: z.string().min(1),
    variantId: z.string().min(1),
  })
  .strict();
export type PublicProductVariant = z.infer<
  typeof publicProductVariantSchema
>;

export const publicProductDetailSchema = publicProductCardSchema
  .omit({ media: true })
  .extend({
    collections: z.array(
      publicCollectionSummarySchema.pick({
        collectionId: true,
        name: true,
        slug: true,
      }),
    ),
    description: z.string().min(1),
    media: z.array(publicProductMediaSchema).min(1),
    seo: z
      .object({
        description: z.string().min(1).optional(),
        title: z.string().min(1).optional(),
      })
      .strict(),
    tags: z.array(z.string().min(1)),
    variants: z.array(publicProductVariantSchema).min(1),
  })
  .strict();
export type PublicProductDetail = z.infer<typeof publicProductDetailSchema>;

export const catalogueFacetsSchema = z
  .object({
    categories: z.array(productCategorySchema),
    colours: z.array(z.string().min(1)),
    materials: z.array(z.string().min(1)),
    priceRange: z
      .object({
        maxPricePaise: moneyPaiseSchema,
        minPricePaise: moneyPaiseSchema,
      })
      .strict()
      .nullable(),
  })
  .strict();
export type CatalogueFacets = z.infer<typeof catalogueFacetsSchema>;

export const paginationSchema = z
  .object({
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    totalItems: z.number().int().nonnegative(),
    totalPages: z.number().int().nonnegative(),
  })
  .strict();
export type Pagination = z.infer<typeof paginationSchema>;

export const publicCollectionListSchema = z
  .object({ items: z.array(publicCollectionSummarySchema) })
  .strict();
export type PublicCollectionList = z.infer<typeof publicCollectionListSchema>;

export const publicProductListSchema = z
  .object({
    facets: catalogueFacetsSchema,
    items: z.array(publicProductCardSchema),
    pagination: paginationSchema,
  })
  .strict();
export type PublicProductList = z.infer<typeof publicProductListSchema>;

const slugSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be URL-safe.");
const filterTextSchema = z.string().trim().min(1).max(80);
const queryBooleanSchema = z
  .enum(["true", "false"])
  .transform((value) => value === "true");
const optionalQueryValue = <TSchema extends z.ZodType>(schema: TSchema) =>
  z.preprocess(
    (value) =>
      typeof value === "string" && value.trim().length === 0
        ? undefined
        : value,
    schema.optional(),
  );
const positiveIntegerQuerySchema = (defaultValue: number, maximum: number) =>
  z
    .string()
    .regex(/^\d+$/, "Expected a positive integer.")
    .transform(Number)
    .pipe(z.number().int().positive().max(maximum))
    .default(defaultValue);
const moneyQuerySchema = z
  .string()
  .regex(/^\d+$/, "Expected integer paise.")
  .transform(Number)
  .pipe(z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER));
const productIdsQuerySchema = z
  .string()
  .max(24 * 25)
  .transform((value) => value.split(","))
  .pipe(
    z
      .array(z.string().regex(/^[a-f\d]{24}$/i, "Expected a product ID."))
      .min(1)
      .max(24)
      .refine((ids) => new Set(ids.map((id) => id.toLowerCase())).size === ids.length, {
        message: "Product IDs must be unique.",
      }),
  );

export const slugPathParametersSchema = z.object({ slug: slugSchema }).strict();
export type SlugPathParameters = z.infer<typeof slugPathParametersSchema>;

export const productListQuerySchema = z
  .object({
    badge: optionalQueryValue(filterTextSchema),
    category: optionalQueryValue(productCategorySchema),
    collection: optionalQueryValue(slugSchema),
    colour: optionalQueryValue(filterTextSchema),
    featured: optionalQueryValue(queryBooleanSchema),
    inStock: optionalQueryValue(queryBooleanSchema),
    ids: optionalQueryValue(productIdsQuerySchema),
    material: optionalQueryValue(filterTextSchema),
    maxPricePaise: optionalQueryValue(moneyQuerySchema),
    minPricePaise: optionalQueryValue(moneyQuerySchema),
    page: positiveIntegerQuerySchema(1, 10_000),
    pageSize: positiveIntegerQuerySchema(12, 48),
    q: optionalQueryValue(z.string().trim().min(1).max(120)),
    sort: productSortSchema.default("featured"),
  })
  .strict()
  .superRefine((query, context) => {
    if (query.ids !== undefined && query.q !== undefined) {
      context.addIssue({ code: "custom", message: "ID selection cannot be combined with search.", path: ["ids"] });
    }
    if (
      query.minPricePaise !== undefined &&
      query.maxPricePaise !== undefined &&
      query.minPricePaise > query.maxPricePaise
    ) {
      context.addIssue({
        code: "custom",
        message: "Minimum price cannot exceed maximum price.",
        path: ["minPricePaise"],
      });
    }
  });
export type ProductListQuery = z.infer<typeof productListQuerySchema>;
