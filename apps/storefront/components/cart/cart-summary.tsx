import type { PublicCart } from "@jewellery/contracts";

import { formatMoneyPaise } from "../../lib/money";

export function CartSummary({
  cart,
  locale,
}: Readonly<{ cart: PublicCart; locale: "en-IN" }>) {
  return (
    <div className="cart-summary">
      {cart.hasInvalidItems ? (
        <p className="cart-summary__notice" role="status">
          Items needing attention are not included in the subtotal.
        </p>
      ) : null}
      <div>
        <span>Subtotal</span>
        <strong>
          {formatMoneyPaise(cart.subtotalPaise, cart.currency, locale)}
        </strong>
      </div>
      <p>Taxes and delivery are calculated at checkout.</p>
    </div>
  );
}
