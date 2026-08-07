import { publicStorefrontConfigSchema } from "@jewellery/config";
import { apiSuccessSchema } from "@jewellery/contracts";
import { cache } from "react";

const storefrontConfigResponseSchema = apiSuccessSchema(
  publicStorefrontConfigSchema,
);
const localApiUrl = "http://localhost:4000";

export class StorefrontConfigError extends Error {
  public constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "StorefrontConfigError";
  }
}

function getApiBaseUrl(): string {
  const configuredUrl = process.env.NEXT_PUBLIC_API_URL;

  if (configuredUrl === undefined && process.env.NODE_ENV === "production") {
    throw new StorefrontConfigError(
      "NEXT_PUBLIC_API_URL must be configured for the production storefront.",
    );
  }

  let apiUrl: URL;

  try {
    apiUrl = new URL(configuredUrl ?? localApiUrl);
  } catch (error: unknown) {
    throw new StorefrontConfigError(
      "NEXT_PUBLIC_API_URL must be a valid absolute URL.",
      { cause: error },
    );
  }

  if (apiUrl.protocol !== "http:" && apiUrl.protocol !== "https:") {
    throw new StorefrontConfigError(
      "NEXT_PUBLIC_API_URL must use HTTP or HTTPS.",
    );
  }

  return apiUrl.origin;
}

export async function fetchStorefrontConfig() {
  let response: Response;

  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1/brand-config`, {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8_000),
    });
  } catch (error: unknown) {
    throw new StorefrontConfigError(
      "The storefront could not reach its configuration service.",
      { cause: error },
    );
  }

  if (!response.ok) {
    throw new StorefrontConfigError(
      `The storefront configuration service returned HTTP ${response.status}.`,
    );
  }

  let payload: unknown;

  try {
    payload = await response.json();
  } catch (error: unknown) {
    throw new StorefrontConfigError(
      "The storefront configuration response was not valid JSON.",
      { cause: error },
    );
  }

  const result = storefrontConfigResponseSchema.safeParse(payload);

  if (!result.success) {
    throw new StorefrontConfigError(
      "The storefront configuration response did not match the public contract.",
      { cause: result.error },
    );
  }

  return result.data.data;
}

export const getStorefrontConfig = cache(fetchStorefrontConfig);
