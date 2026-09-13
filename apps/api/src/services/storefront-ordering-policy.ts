import { ERROR_CODES } from "@jewellery/contracts";
import { ZodError } from "zod";

import { AppError } from "../errors/app-error.js";
import {
  StorefrontModeRepository,
  type StorefrontMode,
  type StorefrontModeRepositoryPort,
} from "../repositories/storefront-mode-repository.js";

export interface StorefrontOrderingPolicyPort {
  requireOrderingEnabled(brandId: string): Promise<void>;
}

export class StorefrontOrderingPolicy implements StorefrontOrderingPolicyPort {
  public constructor(
    private readonly repository: StorefrontModeRepositoryPort = new StorefrontModeRepository(),
  ) {}

  public async requireOrderingEnabled(brandId: string): Promise<void> {
    let mode: StorefrontMode;
    try {
      mode = (await this.repository.findMode(brandId)) ?? "normal";
    } catch (error: unknown) {
      if (!(error instanceof ZodError)) throw error;
      throw new AppError({
        code: ERROR_CODES.SERVICE_UNAVAILABLE,
        message: "Ordering is temporarily unavailable while store settings are reviewed.",
        statusCode: 503,
      });
    }
    if (mode === "normal") return;
    throw new AppError({
      code: ERROR_CODES.CONFLICT,
      message: mode === "catalogue"
        ? "This store is in catalogue mode. Please enquire about products instead of placing an order."
        : "Orders are temporarily paused. Please contact the store for assistance.",
      statusCode: 409,
    });
  }
}
