import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { cartFixture, emptyCartFixture } from "../../test/cart-fixture";
import { CartPageContent } from "./cart-page-content";
import { CartProvider } from "./cart-provider";

const cartApi = vi.hoisted(() => ({
  addCartItem: vi.fn(),
  getCart: vi.fn(),
  removeCartItem: vi.fn(),
  updateCartItem: vi.fn(),
}));

vi.mock("../../lib/cart-api", () => cartApi);

beforeEach(() => {
  cartApi.getCart.mockResolvedValue(cartFixture);
  cartApi.updateCartItem.mockImplementation(
    (_variantId: string, quantity: number) =>
      Promise.resolve({
        ...cartFixture,
        itemCount: quantity,
        items: cartFixture.items.map((item) => ({
          ...item,
          lineTotalPaise: 3_850_000 * quantity,
          quantity,
        })),
        subtotalPaise: 3_850_000 * quantity,
      }),
  );
  cartApi.removeCartItem.mockResolvedValue(emptyCartFixture);
});

describe("persistent cart components", () => {
  it("keeps bag review and removal available without checkout or quantity editing in catalogue mode", async () => {
    render(<CartProvider locale="en-IN" storeMode="catalogue"><CartPageContent locale="en-IN" storeMode="catalogue" /></CartProvider>);
    expect(await screen.findByRole("spinbutton", { name: "Quantity for Moonstone Ring" })).toBeDisabled();
    expect(screen.queryByRole("link", { name: "Continue to checkout" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove" })).toBeEnabled();
  });

  it("updates and removes a cart line using server responses", async () => {
    const user = userEvent.setup();

    render(
      <CartProvider locale="en-IN">
        <CartPageContent locale="en-IN" />
      </CartProvider>,
    );

    const quantity = await screen.findByRole("spinbutton", {
      name: "Quantity for Moonstone Ring",
    });
    await user.clear(quantity);
    await user.type(quantity, "2");
    await user.click(screen.getByRole("button", { name: "Update" }));

    await waitFor(() =>
      expect(cartApi.updateCartItem).toHaveBeenCalledWith(
        "65a000000000000000000003",
        2,
      ),
    );
    expect(await screen.findByText("₹77,000")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove" }));

    await waitFor(() =>
      expect(cartApi.removeCartItem).toHaveBeenCalledWith(
        "65a000000000000000000003",
      ),
    );
    expect(
      await screen.findByRole("heading", { name: "Your shopping bag is empty." }),
    ).toBeInTheDocument();
  });
});
