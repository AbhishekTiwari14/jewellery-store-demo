import type { PublicStorefrontConfig } from "@jewellery/config";
import type { ApiSuccess } from "@jewellery/contracts";
import type { RequestHandler } from "express";

import { asyncHandler } from "../middleware/async-handler.js";
import type { PublicBrandConfigLoader } from "../services/brand-config-service.js";

export function createGetBrandConfig(
  loadBrandConfig: PublicBrandConfigLoader,
  demoMode: boolean,
  paymentMode: "demo" | "razorpay_test",
): RequestHandler {
  return asyncHandler(async (_request, response) => {
    const data: PublicStorefrontConfig = {
      brand: await loadBrandConfig(),
      demoMode,
      paymentMode,
    };
    const body: ApiSuccess<PublicStorefrontConfig> = {
      data,
      success: true,
    };

    response.status(200).json(body);
  });
}
