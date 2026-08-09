import type { Request } from "express";

export const ANONYMOUS_CART_COOKIE_NAME = "jewellery_cart_id";

export function readAnonymousCartId(request: Request): string | undefined {
  const cookieHeader = request.headers.cookie;

  if (cookieHeader === undefined) return undefined;

  for (const cookie of cookieHeader.split(";")) {
    const separatorIndex = cookie.indexOf("=");

    if (separatorIndex < 0) continue;

    if (cookie.slice(0, separatorIndex).trim() === ANONYMOUS_CART_COOKIE_NAME) {
      return cookie.slice(separatorIndex + 1).trim();
    }
  }

  return undefined;
}
