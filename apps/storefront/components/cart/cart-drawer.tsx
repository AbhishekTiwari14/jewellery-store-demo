"use client";

import type { PublicStorefrontMerchandising } from "@jewellery/config";
import Link from "next/link";
import { useEffect, useRef } from "react";

import { CartLineItem } from "./cart-line-item";
import { useCart } from "./cart-provider";
import { CartSummary } from "./cart-summary";

export function CartDrawer({ locale, storeMode = "normal" }: Readonly<{ locale: "en-IN"; storeMode?: PublicStorefrontMerchandising["storeMode"] }>) {
  const { cart, closeCart, error, isLoading, isOpen } = useCart();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeCart();
        return;
      }

      if (event.key !== "Tab") return;

      const focusable = Array.from(
        drawerRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );
      const first = focusable[0];
      const last = focusable.at(-1);

      if (first === undefined || last === undefined) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus();
    };
  }, [closeCart, isOpen]);

  if (!isOpen) return null;

  return (
    <div className="cart-drawer-layer">
      <button
        aria-label="Close shopping bag"
        className="cart-drawer__backdrop"
        onClick={closeCart}
        type="button"
      />
      <aside
        aria-labelledby="cart-drawer-heading"
        aria-modal="true"
        className="cart-drawer"
        ref={drawerRef}
        role="dialog"
      >
        <header className="cart-drawer__header">
          <div>
            <p>Your selection</p>
            <h2 id="cart-drawer-heading">Shopping bag</h2>
          </div>
          <button
            aria-label="Close shopping bag"
            className="cart-drawer__close"
            onClick={closeCart}
            ref={closeButtonRef}
            type="button"
          >
            ×
          </button>
        </header>

        <div aria-busy={isLoading} className="cart-drawer__content">
          {error === null ? null : (
            <p className="cart-message cart-message--error" role="alert">
              {error}
            </p>
          )}
          {cart === null && isLoading ? (
            <p className="cart-message">Preparing your shopping bag…</p>
          ) : null}
          {cart !== null && cart.items.length === 0 ? (
            <div className="cart-empty">
              <p>Your shopping bag is ready for something considered.</p>
              <Link href="/collections" onNavigate={closeCart}>
                Explore collections
              </Link>
            </div>
          ) : null}
          {cart?.items.map((item) => (
            <CartLineItem
              currency={cart.currency}
              item={item}
              key={`${item.variantId}:${item.quantity}:${item.status}`}
              locale={locale}
              orderingEnabled={storeMode === "normal"}
            />
          ))}
        </div>

        {cart === null || cart.items.length === 0 ? null : (
          <footer className="cart-drawer__footer">
            <CartSummary cart={cart} locale={locale} />
            <Link
              className="button button--primary cart-drawer__view"
              href="/cart"
              onNavigate={closeCart}
            >
              View shopping bag
            </Link>
          </footer>
        )}
      </aside>
    </div>
  );
}
