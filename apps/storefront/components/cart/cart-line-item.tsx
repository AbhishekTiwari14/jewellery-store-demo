"use client";

import type { PublicCartItem } from "@jewellery/contracts";
import Link from "next/link";
import { useState } from "react";

import { formatMoneyPaise } from "../../lib/money";
import { ProductImage } from "../catalogue/product-image";
import { Button } from "../ui/primitives";
import { useCart } from "./cart-provider";

type CartLineItemProps = Readonly<{
  currency: "INR";
  item: PublicCartItem;
  locale: "en-IN";
  orderingEnabled?: boolean;
}>;

export function CartLineItem({ currency, item, locale, orderingEnabled = true }: CartLineItemProps) {
  const { closeCart, isLoading, removeItem, updateItem } = useCart();
  const [quantity, setQuantity] = useState(item.quantity);
  const quantityIsValid =
    Number.isInteger(quantity) && quantity >= 1 && quantity <= 99;

  const details = [
    item.variant.material,
    item.variant.colour,
    item.variant.finish,
    item.variant.size === undefined ? undefined : `Size ${item.variant.size}`,
  ].filter((detail): detail is string => detail !== undefined);

  return (
    <article className={`cart-line cart-line--${item.status}`}>
      <div className="cart-line__media">
        {item.image === undefined ? (
          <div aria-hidden="true" className="cart-line__placeholder" />
        ) : (
          <ProductImage alt={item.image.alt} url={item.image.url} />
        )}
      </div>
      <div className="cart-line__body">
        <div>
          {item.slug === undefined ? (
            <h3>{item.name}</h3>
          ) : (
            <h3>
              <Link href={`/products/${item.slug}`} onClick={closeCart}>
                {item.name}
              </Link>
            </h3>
          )}
          <p>{item.variant.title}</p>
          <p>{details.join(" · ")}</p>
        </div>

        {item.status === "available" && item.unitPricePaise !== undefined ? (
          <p className="cart-line__price">
            {formatMoneyPaise(item.unitPricePaise, currency, locale)} each
          </p>
        ) : (
          <p className="cart-line__warning" role="status">
            {item.message ?? "This item needs your attention."}
          </p>
        )}

        <div className="cart-line__actions">
          <label>
            <span className="sr-only">Quantity for {item.name}</span>
            <input
              aria-label={`Quantity for ${item.name}`}
              aria-invalid={!quantityIsValid || undefined}
              disabled={!orderingEnabled || isLoading || item.status !== "available"}
              inputMode="numeric"
              max={99}
              min={1}
              onChange={(event) => setQuantity(Number(event.target.value))}
              type="number"
              value={quantity}
            />
          </label>
          {!orderingEnabled || quantity === item.quantity ? null : (
            <Button
              disabled={isLoading || !quantityIsValid}
              onClick={() => void updateItem(item.variantId, quantity)}
              variant="secondary"
            >
              Update
            </Button>
          )}
          <button
            className="cart-line__remove"
            disabled={isLoading}
            onClick={() => void removeItem(item.variantId)}
            type="button"
          >
            Remove
          </button>
        </div>
      </div>
    </article>
  );
}
