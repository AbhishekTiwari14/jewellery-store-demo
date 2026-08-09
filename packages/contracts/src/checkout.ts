import { z } from "zod";

import { moneyPaiseSchema } from "./money.js";
import { orderConfirmationTokenSchema } from "./order-experience.js";
import { orderStatusSchema, paymentStatusSchema } from "./statuses.js";

export const DEMO_PAYMENT_OUTCOMES = [
  "success",
  "failure",
  "pending",
  "cancel",
] as const;
export const demoPaymentOutcomeSchema = z.enum(DEMO_PAYMENT_OUTCOMES);
export type DemoPaymentOutcome = z.infer<typeof demoPaymentOutcomeSchema>;

const checkoutTextSchema = z.string().trim().min(2).max(100);

export const checkoutContactSchema = z
  .object({
    email: z.email().max(254).transform((value) => value.toLowerCase()),
    name: checkoutTextSchema,
    phone: z
      .string()
      .trim()
      .regex(/^\+?[1-9]\d{7,14}$/, "Enter a valid phone number."),
  })
  .strict();
export type CheckoutContact = z.infer<typeof checkoutContactSchema>;

export const checkoutAddressSchema = z
  .object({
    city: checkoutTextSchema,
    countryCode: z.literal("IN"),
    line1: z.string().trim().min(5).max(150),
    line2: z.string().trim().min(2).max(150).optional(),
    postalCode: z
      .string()
      .trim()
      .regex(/^[1-9]\d{5}$/, "Enter a valid six-digit Indian PIN code."),
    recipientName: checkoutTextSchema,
    state: checkoutTextSchema,
  })
  .strict();
export type CheckoutAddress = z.infer<typeof checkoutAddressSchema>;

export const checkoutIdempotencyKeySchema = z
  .string()
  .trim()
  .min(16)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/, "Expected an opaque URL-safe idempotency key.");

export const anonymousCartIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{32,128}$/, "Expected a valid anonymous cart ID.");

export const guestCheckoutBodySchema = z
  .object({
    address: checkoutAddressSchema,
    contact: checkoutContactSchema,
    demoPaymentOutcome: demoPaymentOutcomeSchema,
    discountCode: z
      .string()
      .trim()
      .min(3)
      .max(32)
      .transform((value) => value.toUpperCase())
      .optional(),
    idempotencyKey: checkoutIdempotencyKeySchema,
  })
  .strict();
export type GuestCheckoutBody = z.infer<typeof guestCheckoutBodySchema>;

const checkoutResultItemSchema = z
  .object({
    imageUrl: z.url().optional(),
    lineTotalPaise: moneyPaiseSchema,
    productName: z.string().min(1),
    quantity: z.number().int().min(1).max(99),
    unitPricePaise: moneyPaiseSchema,
    variant: z
      .object({
        colour: z.string().min(1),
        finish: z.string().min(1),
        material: z.string().min(1),
        size: z.string().min(1).optional(),
        title: z.string().min(1),
      })
      .strict(),
  })
  .strict();

export const guestCheckoutResultSchema = z
  .object({
    confirmationToken: orderConfirmationTokenSchema.optional(),
    currency: z.literal("INR"),
    discountPaise: moneyPaiseSchema,
    items: z.array(checkoutResultItemSchema).min(1),
    orderNumber: z.string().min(1),
    orderStatus: orderStatusSchema,
    paymentStatus: paymentStatusSchema,
    shippingPaise: moneyPaiseSchema,
    subtotalPaise: moneyPaiseSchema,
    taxPaise: moneyPaiseSchema,
    totalPaise: moneyPaiseSchema,
  })
  .strict();
export type GuestCheckoutResult = z.infer<typeof guestCheckoutResultSchema>;
