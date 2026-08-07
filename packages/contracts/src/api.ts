import type { AppError } from "./errors.js";
import { z } from "zod";

export type ApiSuccess<T> = Readonly<{
  success: true;
  data: T;
  meta?: Readonly<Record<string, unknown>>;
}>;

export type ApiFailure = Readonly<{
  success: false;
  error: AppError;
}>;

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export function apiSuccessSchema<TSchema extends z.ZodType>(
  dataSchema: TSchema,
) {
  return z
    .object({
      data: dataSchema,
      meta: z.record(z.string(), z.unknown()).optional(),
      success: z.literal(true),
    })
    .strict();
}

export const apiSuccessUnknownSchema = apiSuccessSchema(z.unknown());
