import { z } from "zod";

import { moneyPaiseSchema } from "./money.js";

export const CART_ITEM_STATUSES = [
  "available",
  "out_of_stock",
  "unavailable",
] as const;
export const cartItemStatusSchema = z.enum(CART_ITEM_STATUSES);
export type CartItemStatus = z.infer<typeof cartItemStatusSchema>;

export const cartQuantitySchema = z.number().int().min(1).max(99);

const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Expected a MongoDB object identifier.");

export const addCartItemBodySchema = z
  .object({
    quantity: cartQuantitySchema,
    variantId: objectIdSchema,
  })
  .strict();
export type AddCartItemBody = z.infer<typeof addCartItemBodySchema>;

export const updateCartItemBodySchema = z
  .object({ quantity: cartQuantitySchema })
  .strict();
export type UpdateCartItemBody = z.infer<typeof updateCartItemBodySchema>;

export const cartItemPathParametersSchema = z
  .object({ variantId: objectIdSchema })
  .strict();
export type CartItemPathParameters = z.infer<
  typeof cartItemPathParametersSchema
>;

export const publicCartItemSchema = z
  .object({
    compareAtPricePaise: moneyPaiseSchema.optional(),
    image: z
      .object({ alt: z.string().min(1), url: z.url() })
      .strict()
      .optional(),
    lineTotalPaise: moneyPaiseSchema.optional(),
    message: z.string().min(1).optional(),
    name: z.string().min(1),
    productId: objectIdSchema,
    quantity: cartQuantitySchema,
    slug: z.string().min(1).optional(),
    status: cartItemStatusSchema,
    unitPricePaise: moneyPaiseSchema.optional(),
    variant: z
      .object({
        colour: z.string().min(1).optional(),
        finish: z.string().min(1).optional(),
        material: z.string().min(1).optional(),
        size: z.string().min(1).optional(),
        title: z.string().min(1),
      })
      .strict(),
    variantId: objectIdSchema,
  })
  .strict();
export type PublicCartItem = z.infer<typeof publicCartItemSchema>;

export const publicCartSchema = z
  .object({
    currency: z.literal("INR"),
    hasInvalidItems: z.boolean(),
    itemCount: z.number().int().nonnegative(),
    items: z.array(publicCartItemSchema),
    subtotalPaise: moneyPaiseSchema,
  })
  .strict();
export type PublicCart = z.infer<typeof publicCartSchema>;
