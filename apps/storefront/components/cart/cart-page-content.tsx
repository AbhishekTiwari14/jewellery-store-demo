"use client";

import type { PublicStorefrontMerchandising } from "@jewellery/config";
import Link from "next/link";

import { ButtonLink, Heading } from "../ui/primitives";
import { CartLineItem } from "./cart-line-item";
import { useCart } from "./cart-provider";
import { CartSummary } from "./cart-summary";

export function CartPageContent({ locale, storeMode = "normal" }: Readonly<{ locale: "en-IN"; storeMode?: PublicStorefrontMerchandising["storeMode"] }>) {
  const { cart, error, isLoading } = useCart();

  if (cart === null && isLoading) {
    return <p className="cart-message">Preparing your shopping bag…</p>;
  }

  if (cart === null) {
    return (
      <div className="cart-empty cart-empty--page">
        <Heading as="h1">Your bag is taking a brief pause.</Heading>
        <p className="cart-message cart-message--error" role="alert">
          {error ?? "The shopping bag could not be loaded."}
        </p>
      </div>
    );
  }

  if (cart.items.length === 0) {
    return (
      <div className="cart-empty cart-empty--page">
        <Heading as="h1">Your shopping bag is empty.</Heading>
        <p>Discover a piece worth keeping close.</p>
        <Link href="/collections">Explore collections</Link>
      </div>
    );
  }

  return (
    <>
      <div className="cart-page__heading">
        <div>
          <p className="eyebrow">Your selection</p>
          <Heading as="h1">Shopping bag</Heading>
        </div>
        <p>{cart.itemCount} {cart.itemCount === 1 ? "item" : "items"}</p>
      </div>
      {error === null ? null : (
        <p className="cart-message cart-message--error" role="alert">
          {error}
        </p>
      )}
      <div aria-busy={isLoading} className="cart-page__layout">
        <div className="cart-page__lines">
          {cart.items.map((item) => (
            <CartLineItem
              currency={cart.currency}
              item={item}
              key={`${item.variantId}:${item.quantity}:${item.status}`}
              locale={locale}
              orderingEnabled={storeMode === "normal"}
            />
          ))}
        </div>
        <aside aria-label="Order summary" className="cart-page__summary">
          <h2>Summary</h2>
          <CartSummary cart={cart} locale={locale} />
          {storeMode !== "normal" ? (
            <p className="cart-page__checkout-note" role="status">Online ordering is currently unavailable. Your bag remains available to review.</p>
          ) : cart.hasInvalidItems ? (
            <p className="cart-page__checkout-note">
              Resolve unavailable items before checkout.
            </p>
          ) : (
            <ButtonLink className="cart-page__checkout" href="/checkout">
              Continue to checkout
            </ButtonLink>
          )}
        </aside>
      </div>
    </>
  );
}
