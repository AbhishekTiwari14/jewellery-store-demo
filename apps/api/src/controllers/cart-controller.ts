import type {
  AddCartItemBody,
  ApiSuccess,
  CartItemPathParameters,
  PublicCart,
  UpdateCartItemBody,
} from "@jewellery/contracts";
import type { Request, RequestHandler, Response } from "express";

import { asyncHandler } from "../middleware/async-handler.js";
import { getValidatedRequestInput } from "../middleware/validate-request.js";
import type {
  CartServicePort,
  CartSession,
} from "../services/cart-service.js";

export const ANONYMOUS_CART_COOKIE_NAME = "jewellery_cart_id";

function readCookie(request: Request, name: string): string | undefined {
  const cookieHeader = request.headers.cookie;

  if (cookieHeader === undefined) {
    return undefined;
  }

  for (const cookie of cookieHeader.split(";")) {
    const separatorIndex = cookie.indexOf("=");

    if (separatorIndex < 0) {
      continue;
    }

    const cookieName = cookie.slice(0, separatorIndex).trim();

    if (cookieName === name) {
      return cookie.slice(separatorIndex + 1).trim();
    }
  }

  return undefined;
}

function sendCart(
  response: Response,
  session: CartSession,
  production: boolean,
): void {
  const body: ApiSuccess<PublicCart> = {
    data: session.cart,
    success: true,
  };

  response
    .cookie(ANONYMOUS_CART_COOKIE_NAME, session.cartId, {
      expires: session.expiresAt,
      httpOnly: true,
      path: "/api/v1",
      sameSite: production ? "none" : "lax",
      secure: production,
    })
    .status(200)
    .json(body);
}

export function createGetCart(
  service: CartServicePort,
  production: boolean,
): RequestHandler {
  return asyncHandler(async (request, response) => {
    const session = await service.getCart(
      readCookie(request, ANONYMOUS_CART_COOKIE_NAME),
    );
    sendCart(response, session, production);
  });
}

export function createAddCartItem(
  service: CartServicePort,
  production: boolean,
): RequestHandler {
  return asyncHandler(async (request, response) => {
    const input = getValidatedRequestInput<AddCartItemBody>(request, "body");
    const session = await service.addItem(
      readCookie(request, ANONYMOUS_CART_COOKIE_NAME),
      input,
    );
    sendCart(response, session, production);
  });
}

export function createUpdateCartItem(
  service: CartServicePort,
  production: boolean,
): RequestHandler {
  return asyncHandler(async (request, response) => {
    const input = getValidatedRequestInput<UpdateCartItemBody>(request, "body");
    const { variantId } =
      getValidatedRequestInput<CartItemPathParameters>(request, "params");
    const session = await service.updateItem(
      readCookie(request, ANONYMOUS_CART_COOKIE_NAME),
      variantId,
      input,
    );
    sendCart(response, session, production);
  });
}

export function createRemoveCartItem(
  service: CartServicePort,
  production: boolean,
): RequestHandler {
  return asyncHandler(async (request, response) => {
    const { variantId } =
      getValidatedRequestInput<CartItemPathParameters>(request, "params");
    const session = await service.removeItem(
      readCookie(request, ANONYMOUS_CART_COOKIE_NAME),
      variantId,
    );
    sendCart(response, session, production);
  });
}
