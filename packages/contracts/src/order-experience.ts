import { z } from "zod";

import { moneyPaiseSchema } from "./money.js";
import {
  fulfilmentStatusSchema,
  orderStatusSchema,
  paymentStatusSchema,
} from "./statuses.js";

export const orderConfirmationTokenSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{43}$/, "Expected a valid confirmation token.");

export const orderConfirmationBodySchema = z
  .object({ token: orderConfirmationTokenSchema })
  .strict();
export type OrderConfirmationBody = z.infer<typeof orderConfirmationBodySchema>;

export const publicOrderTrackingBodySchema = z
  .object({
    email: z.email().max(254).transform((value) => value.toLowerCase()).optional(),
    orderNumber: z
      .string()
      .trim()
      .min(8)
      .max(40)
      .regex(/^[A-Za-z0-9-]+$/, "Enter a valid order number.")
      .transform((value) => value.toUpperCase()),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[1-9]\d{7,14}$/, "Enter a valid phone number.")
      .optional(),
  })
  .strict()
  .refine((value) => (value.email === undefined) !== (value.phone === undefined), {
    message: "Provide either the checkout email or phone number.",
    path: ["email"],
  });
export type PublicOrderTrackingBody = z.infer<
  typeof publicOrderTrackingBodySchema
>;

const publicOrderItemSchema = z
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

export const orderTimelineEventSchema = z
  .object({
    label: z.string().min(1),
    occurredAt: z.iso.datetime().optional(),
    state: z.enum(["completed", "current", "failed", "upcoming"]),
  })
  .strict();

export const publicOrderExperienceSchema = z
  .object({
    createdAt: z.iso.datetime(),
    currency: z.literal("INR"),
    discountPaise: moneyPaiseSchema,
    fulfilmentStatus: fulfilmentStatusSchema,
    items: z.array(publicOrderItemSchema).min(1),
    orderNumber: z.string().min(1),
    orderStatus: orderStatusSchema,
    paymentStatus: paymentStatusSchema,
    placedAt: z.iso.datetime().optional(),
    shippingPaise: moneyPaiseSchema,
    subtotalPaise: moneyPaiseSchema,
    taxPaise: moneyPaiseSchema,
    timeline: z
      .object({
        fulfilment: z.array(orderTimelineEventSchema).min(1),
        payment: z.array(orderTimelineEventSchema).min(1),
      })
      .strict(),
    totalPaise: moneyPaiseSchema,
  })
  .strict();
export type PublicOrderExperience = z.infer<typeof publicOrderExperienceSchema>;
