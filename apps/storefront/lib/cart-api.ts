import {
  addCartItemBodySchema,
  publicCartSchema,
  updateCartItemBodySchema,
  type PublicCart,
} from "@jewellery/contracts";

import { getPublicApiBaseUrl, PublicApiError } from "./public-api-client";

const CART_PATH = "/api/v1/cart";

async function requestCart(
  path: string,
  options: Readonly<{ body?: unknown; method: "DELETE" | "GET" | "PATCH" | "POST" }>,
): Promise<PublicCart> {
  let response: Response;

  try {
    response = await fetch(`${getPublicApiBaseUrl()}${path}`, {
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      method: options.method,
      signal: AbortSignal.timeout(20_000),
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
    });
  } catch (error: unknown) {
    throw new PublicApiError("The cart service could not be reached.", {
      cause: error,
    });
  }

  if (!response.ok) {
    throw new PublicApiError(
      response.status === 409
        ? "That selection is no longer available. Please review your cart."
        : `The cart service returned HTTP ${response.status}.`,
      { statusCode: response.status },
    );
  }

  let payload: unknown;

  try {
    payload = await response.json();
  } catch (error: unknown) {
    throw new PublicApiError("The cart service response was not valid JSON.", {
      cause: error,
    });
  }

  if (
    typeof payload !== "object" ||
    payload === null ||
    !("success" in payload) ||
    payload.success !== true ||
    !("data" in payload)
  ) {
    throw new PublicApiError("The cart service response was not successful.");
  }

  try {
    return publicCartSchema.parse(payload.data);
  } catch (error: unknown) {
    throw new PublicApiError("The cart response did not match its contract.", {
      cause: error,
    });
  }
}

export function getCart(): Promise<PublicCart> {
  return requestCart(CART_PATH, { method: "GET" });
}

export function addCartItem(input: Readonly<{ quantity: number; variantId: string }>) {
  const body = addCartItemBodySchema.parse(input);
  return requestCart(`${CART_PATH}/items`, { body, method: "POST" });
}

export function updateCartItem(variantId: string, quantity: number) {
  const body = updateCartItemBodySchema.parse({ quantity });
  return requestCart(`${CART_PATH}/items/${encodeURIComponent(variantId)}`, {
    body,
    method: "PATCH",
  });
}

export function removeCartItem(variantId: string) {
  return requestCart(`${CART_PATH}/items/${encodeURIComponent(variantId)}`, {
    method: "DELETE",
  });
}
