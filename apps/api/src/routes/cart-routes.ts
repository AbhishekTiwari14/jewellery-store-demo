import {
  addCartItemBodySchema,
  cartItemPathParametersSchema,
  noQueryParametersSchema,
  updateCartItemBodySchema,
} from "@jewellery/contracts";
import { Router } from "express";

import {
  createAddCartItem,
  createGetCart,
  createRemoveCartItem,
  createUpdateCartItem,
} from "../controllers/cart-controller.js";
import { validateRequest } from "../middleware/validate-request.js";
import type { CartServicePort } from "../services/cart-service.js";

export function createCartRouter(
  service: CartServicePort,
  production: boolean,
): Router {
  const router = Router();

  router.get(
    "/cart",
    validateRequest({ query: noQueryParametersSchema }),
    createGetCart(service, production),
  );
  router.post(
    "/cart/items",
    validateRequest({
      body: addCartItemBodySchema,
      query: noQueryParametersSchema,
    }),
    createAddCartItem(service, production),
  );
  router.patch(
    "/cart/items/:variantId",
    validateRequest({
      body: updateCartItemBodySchema,
      params: cartItemPathParametersSchema,
      query: noQueryParametersSchema,
    }),
    createUpdateCartItem(service, production),
  );
  router.delete(
    "/cart/items/:variantId",
    validateRequest({
      params: cartItemPathParametersSchema,
      query: noQueryParametersSchema,
    }),
    createRemoveCartItem(service, production),
  );

  return router;
}
