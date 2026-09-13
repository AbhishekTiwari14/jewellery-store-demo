"use client";

import type { PublicStorefrontMerchandising } from "@jewellery/config";
import type { PublicProductVariant } from "@jewellery/contracts";
import { ANALYTICS_EVENT_NAMES } from "@jewellery/analytics";
import { useMemo, useState } from "react";

import { formatMoneyPaise } from "../../lib/money";
import { useCart } from "../cart/cart-provider";
import { Button } from "../ui/primitives";
import { useAnalytics } from "../analytics/analytics-provider";
import { contactLabel, createContactHref } from "../../lib/contact-link";

type ProductPurchasePanelProps = Readonly<{
  currency: "INR";
  locale: "en-IN";
  productId: string;
  productName: string;
  storeMode?: PublicStorefrontMerchandising["storeMode"];
  enquiryContact?: PublicStorefrontMerchandising["floatingContact"];
  variants: readonly PublicProductVariant[];
}>;

export function ProductPurchasePanel({
  currency,
  locale,
  productId,
  productName,
  storeMode = "normal",
  enquiryContact,
  variants,
}: ProductPurchasePanelProps) {
  const initialVariant =
    variants.find((variant) => variant.availability === "in_stock") ?? variants[0];
  const [selectedId, setSelectedId] = useState(initialVariant?.variantId ?? "");
  const [quantity, setQuantity] = useState(1);
  const [isAdding, setIsAdding] = useState(false);
  const quantityIsValid =
    Number.isInteger(quantity) && quantity >= 1 && quantity <= 99;
  const { addItem, error } = useCart();
  const track = useAnalytics();
  const selected = useMemo(
    () => variants.find((variant) => variant.variantId === selectedId),
    [selectedId, variants],
  );

  if (selected === undefined) {
    return <p className="cart-message cart-message--error">No variant is available.</p>;
  }

  const details = (variant: PublicProductVariant) =>
    [variant.material, variant.colour, variant.finish, variant.size]
      .filter((detail, index, all) =>
        detail !== undefined && all.indexOf(detail) === index,
      )
      .join(" · ");

  const addSelectedVariant = async () => {
    setIsAdding(true);
    const added = await addItem(selected.variantId, quantity);
    if (added) {
      track(ANALYTICS_EVENT_NAMES.ADD_TO_CART, {
        productId,
        quantity,
        variantId: selected.variantId,
      });
    }
    setIsAdding(false);
  };

  return (
    <div className="purchase-panel">
      <div aria-live="polite" className="purchase-panel__price">
        <strong>{formatMoneyPaise(selected.pricePaise, currency, locale)}</strong>
        {selected.compareAtPricePaise === undefined ? null : (
          <del>
            {formatMoneyPaise(selected.compareAtPricePaise, currency, locale)}
          </del>
        )}
      </div>

      <fieldset className="variant-picker">
        <legend>Choose a finish</legend>
        <div className="variant-picker__options">
          {variants.map((variant) => (
            <label
              className={
                variant.availability === "out_of_stock"
                  ? "variant-option variant-option--unavailable"
                  : "variant-option"
              }
              key={variant.variantId}
            >
              <input
                checked={selectedId === variant.variantId}
                name="product-variant"
                onChange={() => {
                  setSelectedId(variant.variantId);
                  track(ANALYTICS_EVENT_NAMES.VARIANT_SELECTED, {
                    productId,
                    variantId: variant.variantId,
                  });
                }}
                type="radio"
                value={variant.variantId}
              />
              <span>
                <strong>{variant.title}</strong>
                <small>{details(variant)}</small>
                <small>
                  {formatMoneyPaise(variant.pricePaise, currency, locale)}
                  {variant.availability === "out_of_stock" ? " · Unavailable" : ""}
                </small>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <p
        className={
          selected.availability === "in_stock"
            ? "availability availability--in-stock"
            : "availability"
        }
        role="status"
      >
        {selected.availability === "in_stock"
          ? storeMode === "normal" ? "Ready to add to your shopping bag" : "Available to view and enquire"
          : "This finish is currently unavailable"}
      </p>

      {storeMode === "catalogue" ? (
        <div className="purchase-panel__actions">
          {enquiryContact === undefined ? null : (
            <a
              className="button button--primary"
              href={createContactHref(enquiryContact)}
              onClick={(event) => {
                if (enquiryContact.type !== "whatsapp") return;
                event.currentTarget.href = createContactHref(
                  { ...enquiryContact, defaultMessage: enquiryContact.defaultMessage ?? "Hi, I'm interested in {{productName}}\n{{productUrl}}" },
                  { productName, productUrl: `${window.location.origin}${window.location.pathname}` },
                );
              }}
              rel={enquiryContact.type === "whatsapp" ? "noopener noreferrer" : undefined}
              target={enquiryContact.type === "whatsapp" ? "_blank" : undefined}
            >
              {contactLabel(enquiryContact)}
            </a>
          )}
        </div>
      ) : storeMode === "orders_paused" ? (
        <p className="cart-message" role="status">Online ordering is paused. Please contact client service for assistance.</p>
      ) : <div className="purchase-panel__actions">
        <label>
          <span>Quantity</span>
          <input
            aria-label={`Quantity for ${productName}`}
            aria-invalid={!quantityIsValid || undefined}
            inputMode="numeric"
            max={99}
            min={1}
            onChange={(event) => setQuantity(Number(event.target.value))}
            type="number"
            value={quantity}
          />
        </label>
        <Button
          disabled={
            selected.availability !== "in_stock" ||
            isAdding ||
            !quantityIsValid
          }
          onClick={() => void addSelectedVariant()}
        >
          {isAdding ? "Adding…" : "Add to bag"}
        </Button>
      </div>}
      {error === null ? null : (
        <p className="cart-message cart-message--error" role="alert">
          {error}
        </p>
      )}
      {storeMode === "normal" ? <p className="purchase-panel__assurance">
        Price and availability are confirmed securely when your bag is updated.
      </p> : null}
    </div>
  );
}
