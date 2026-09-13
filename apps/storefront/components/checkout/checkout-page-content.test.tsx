import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cartFixture } from "../../test/cart-fixture";
import { CheckoutPageContent } from "./checkout-page-content";

const checkoutApi = vi.hoisted(() => ({
  submitGuestCheckout: vi.fn(),
}));
const refreshCart = vi.hoisted(() => vi.fn());
const track = vi.hoisted(() => vi.fn());

vi.mock("../../lib/checkout-api", () => checkoutApi);
vi.mock("../cart/cart-provider", () => ({
  useCart: () => ({
    cart: cartFixture,
    error: null,
    isLoading: false,
    refreshCart,
  }),
}));
vi.mock("../analytics/analytics-provider", () => ({
  useAnalytics: () => track,
}));

const paidResult = {
  confirmationToken: "a".repeat(43),
  currency: "INR" as const,
  discountPaise: 0,
  items: [
    {
      lineTotalPaise: 3_850_000,
      productName: "Moonstone Ring",
      quantity: 1,
      unitPricePaise: 3_850_000,
      variant: {
        colour: "Warm Gold",
        finish: "Polished",
        material: "18K Gold Vermeil",
        title: "Warm Gold",
      },
    },
  ],
  orderNumber: "ORD-2026-ABCDEF1234",
  orderStatus: "confirmed" as const,
  paymentStatus: "paid" as const,
  shippingPaise: 0,
  subtotalPaise: 3_850_000,
  taxPaise: 0,
  totalPaise: 3_850_000,
};

beforeEach(() => {
  checkoutApi.submitGuestCheckout.mockResolvedValue(paidResult);
  refreshCart.mockResolvedValue(true);
  vi.stubGlobal("crypto", {
    randomUUID: () => "11111111-2222-4333-8444-555555555555",
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("guest checkout page", () => {
  it.each(["catalogue", "orders_paused"] as const)("hides the order form in %s mode", (storeMode) => {
    render(<CheckoutPageContent demoMode discountCodesEnabled locale="en-IN" storeMode={storeMode} />);
    expect(screen.getByRole("heading", { name: "Online ordering is unavailable." })).toBeVisible();
    expect(screen.queryByRole("button", { name: /Place|Pay|Complete/i })).not.toBeInTheDocument();
    expect(screen.queryByText("No real payment will be charged.")).not.toBeInTheDocument();
  });

  it("shows the payment disclosure and submits accessible guest details", async () => {
    render(<CheckoutPageContent demoMode discountCodesEnabled locale="en-IN" />);

    expect(
      screen.getByText("No real payment will be charged."),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "Demo Customer" },
    });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "demo.customer@example.test" },
    });
    fireEvent.change(screen.getByLabelText("Phone"), {
      target: { value: "+919876543210" },
    });
    fireEvent.change(screen.getByLabelText("Recipient name"), {
      target: { value: "Demo Customer" },
    });
    fireEvent.change(screen.getByLabelText("Address line 1"), {
      target: { value: "14 Fictional Demo Avenue" },
    });
    fireEvent.change(screen.getByLabelText("City"), {
      target: { value: "Mumbai" },
    });
    fireEvent.change(screen.getByLabelText("State"), {
      target: { value: "Maharashtra" },
    });
    fireEvent.change(screen.getByLabelText("PIN code"), {
      target: { value: "400001" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Place demo order" }));

    await waitFor(() =>
      expect(checkoutApi.submitGuestCheckout).toHaveBeenCalledWith(
        expect.objectContaining({
          demoPaymentOutcome: "success",
          idempotencyKey:
            "checkout_11111111_2222_4333_8444_555555555555",
        }),
      ),
    );
    expect(
      await screen.findByRole("heading", { name: "Order confirmed" }),
    ).toBeInTheDocument();
    expect(screen.getByText("ORD-2026-ABCDEF1234")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "View order confirmation" }),
    ).toHaveAttribute(
      "href",
      `/order-confirmation?token=${"a".repeat(43)}`,
    );
    expect(refreshCart).toHaveBeenCalledOnce();
  });

  it("does not expose the demo checkout form outside DEMO_MODE", () => {
    render(<CheckoutPageContent demoMode={false} discountCodesEnabled locale="en-IN" />);

    expect(
      screen.getByRole("heading", { name: "Checkout is not configured." }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Place demo order" }),
    ).not.toBeInTheDocument();
  });
});
