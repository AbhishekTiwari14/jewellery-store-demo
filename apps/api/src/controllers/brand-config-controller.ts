import type { PublicStorefrontConfig } from "@jewellery/config";
import type { ApiSuccess } from "@jewellery/contracts";
import type { RequestHandler } from "express";

import { asyncHandler } from "../middleware/async-handler.js";
import type { PublicBrandConfigLoader } from "../services/brand-config-service.js";
import type { PublicStorefrontMerchandisingLoader } from "../services/storefront-config-service.js";

export function createGetBrandConfig(
  loadBrandConfig: PublicBrandConfigLoader,
  loadMerchandisingConfig: PublicStorefrontMerchandisingLoader,
  demoMode: boolean,
  paymentMode: "demo" | "razorpay_test",
): RequestHandler {
  return asyncHandler(async (_request, response) => {
    const brand = await loadBrandConfig();
    const data: PublicStorefrontConfig = {
      brand,
      demoMode,
      merchandising: await loadMerchandisingConfig(brand),
      paymentMode,
    };
    const body: ApiSuccess<PublicStorefrontConfig> = {
      data,
      success: true,
    };

    response.setHeader(
      "Cache-Control",
      "public, max-age=60, stale-while-revalidate=300",
    );
    response.status(200).json(body);
  });
}
