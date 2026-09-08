import { publicStorefrontConfigSchema } from "@jewellery/config";
import { connection } from "next/server";
import { cache } from "react";

import { fetchPublicApi, PublicApiError } from "./public-api-client";

export class StorefrontConfigError extends PublicApiError {
  public constructor(
    message: string,
    options?: Readonly<{ cause?: unknown; statusCode?: number }>,
  ) {
    super(message, options);
    this.name = "StorefrontConfigError";
  }
}

export async function fetchStorefrontConfig() {
  try {
    return await fetchPublicApi(
      "/api/v1/brand-config",
      publicStorefrontConfigSchema,
      { revalidateSeconds: 60 },
    );
  } catch (error: unknown) {
    if (error instanceof PublicApiError) {
      throw new StorefrontConfigError(error.message, {
        cause: error,
        ...(error.statusCode === undefined
          ? {}
          : { statusCode: error.statusCode }),
      });
    }

    throw new StorefrontConfigError(
      "The storefront configuration could not be loaded.",
      { cause: error },
    );
  }
}

async function fetchRequestStorefrontConfig() {
  await connection();
  return fetchStorefrontConfig();
}

export const getStorefrontConfig = cache(fetchRequestStorefrontConfig);
