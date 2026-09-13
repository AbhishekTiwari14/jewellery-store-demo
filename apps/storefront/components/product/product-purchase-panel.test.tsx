import { publicProductVariantSchema } from "@jewellery/contracts";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { cartFixture, emptyCartFixture } from "../../test/cart-fixture";
import { CartProvider } from "../cart/cart-provider";
import { ProductPurchasePanel } from "./product-purchase-panel";

const cartApi = vi.hoisted(() => ({
  addCartItem: vi.fn(),
  getCart: vi.fn(),
  removeCartItem: vi.fn(),
  updateCartItem: vi.fn(),
}));
const track = vi.hoisted(() => vi.fn());

vi.mock("../../lib/cart-api", () => cartApi);
vi.mock("../analytics/analytics-provider", () => ({
  useAnalytics: () => track,
}));

const variants = [
  publicProductVariantSchema.parse({
    availability: "in_stock",
    colour: "Warm Gold",
    compareAtPricePaise: 4_500_000,
    finish: "Polished",
    material: "18K Gold Vermeil",
    pricePaise: 3_850_000,
    title: "Warm Gold",
    variantId: "65a000000000000000000003",
  }),
  publicProductVariantSchema.parse({
    availability: "in_stock",
    colour: "Rose Gold",
    finish: "Satin",
    material: "18K Gold Vermeil",
    pricePaise: 4_050_000,
    title: "Rose Gold",
    variantId: "65a000000000000000000004",
  }),
] as const;

beforeEach(() => {
  vi.clearAllMocks();
  cartApi.getCart.mockResolvedValue(emptyCartFixture);
  cartApi.addCartItem.mockResolvedValue(cartFixture);
});

describe("ProductPurchasePanel", () => {
  it("replaces purchase actions with a product enquiry in catalogue mode", async () => {
    render(<CartProvider locale="en-IN"><ProductPurchasePanel currency="INR" locale="en-IN" productId="65a000000000000000000001" productName="Moonstone Ring" storeMode="catalogue" enquiryContact={{ contact: "+919876543210", enabled: true, type: "whatsapp" }} variants={variants} /></CartProvider>);
    expect(screen.getByRole("link", { name: "Chat on WhatsApp" })).toHaveAttribute("href", "https://wa.me/919876543210");
    expect(screen.queryByRole("button", { name: "Add to bag" })).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Rose Gold/i })).toBeEnabled();
  });

  it("shows a pause notice instead of purchase actions in vacation mode", () => {
    render(<CartProvider locale="en-IN"><ProductPurchasePanel currency="INR" locale="en-IN" productId="65a000000000000000000001" productName="Moonstone Ring" storeMode="orders_paused" variants={variants} /></CartProvider>);
    expect(screen.getByText(/Online ordering is paused/)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Add to bag" })).not.toBeInTheDocument();
  });
  it("updates variant price and submits only variant identity and quantity", async () => {
    const user = userEvent.setup();

    render(
      <CartProvider locale="en-IN">
        <ProductPurchasePanel
          currency="INR"
          locale="en-IN"
          productId="65a000000000000000000001"
          productName="Moonstone Ring"
          variants={variants}
        />
      </CartProvider>,
    );

    await waitFor(() => expect(cartApi.getCart).toHaveBeenCalledOnce());
    await user.click(screen.getByRole("radio", { name: /Rose Gold/i }));
    expect(screen.getAllByText("₹40,500").length).toBeGreaterThan(0);
    const quantity = screen.getByRole("spinbutton", {
      name: "Quantity for Moonstone Ring",
    });
    await user.clear(quantity);
    await user.type(quantity, "2");
    await user.click(screen.getByRole("button", { name: "Add to bag" }));

    await waitFor(() =>
      expect(cartApi.addCartItem).toHaveBeenCalledWith({
        quantity: 2,
        variantId: "65a000000000000000000004",
      }),
    );
    expect(
      screen.getByRole("dialog", { name: "Shopping bag" }),
    ).toBeInTheDocument();
  });
});
