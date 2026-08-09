import type {
  AddCartItemBody,
  ApiSuccess,
  CartItemPathParameters,
  PublicCart,
  UpdateCartItemBody,
} from "@jewellery/contracts";
import type { RequestHandler, Response } from "express";

import {
  ANONYMOUS_CART_COOKIE_NAME,
  readAnonymousCartId,
} from "../lib/anonymous-cart-cookie.js";
import { asyncHandler } from "../middleware/async-handler.js";
import { getValidatedRequestInput } from "../middleware/validate-request.js";
import type {
  CartServicePort,
  CartSession,
} from "../services/cart-service.js";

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
      readAnonymousCartId(request),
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
      readAnonymousCartId(request),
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
      readAnonymousCartId(request),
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
      readAnonymousCartId(request),
      variantId,
    );
    sendCart(response, session, production);
  });
}
