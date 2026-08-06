import type { AppError } from "./errors.js";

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
