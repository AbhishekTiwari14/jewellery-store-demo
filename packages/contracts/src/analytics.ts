import { clientAnalyticsEventNameSchema } from "@jewellery/analytics";
import { z } from "zod";

const analyticsIdentifierSchema = z.uuid();

export const clientAnalyticsEventInputSchema = z
  .object({
    anonymousId: analyticsIdentifierSchema,
    eventId: analyticsIdentifierSchema,
    name: clientAnalyticsEventNameSchema,
    properties: z.record(z.string().trim().min(1).max(80), z.unknown()),
    sessionId: analyticsIdentifierSchema,
  })
  .strict()
  .superRefine((value, context) => {
    if (Object.keys(value.properties).length > 30) {
      context.addIssue({
        code: "custom",
        message: "Analytics events may contain at most 30 properties.",
        path: ["properties"],
      });
    }
  });
export type ClientAnalyticsEventInput = z.infer<
  typeof clientAnalyticsEventInputSchema
>;

export const clientAnalyticsEventResultSchema = z
  .object({ accepted: z.literal(true), eventId: analyticsIdentifierSchema })
  .strict();
export type ClientAnalyticsEventResult = z.infer<
  typeof clientAnalyticsEventResultSchema
>;
