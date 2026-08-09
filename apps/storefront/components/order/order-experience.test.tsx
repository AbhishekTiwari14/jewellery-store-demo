import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { orderFixture } from "../../test/order-fixture";
import { OrderConfirmationContent } from "./order-confirmation-content";
import { OrderTrackingContent } from "./order-tracking-content";

const orderApi = vi.hoisted(() => ({
  getOrderConfirmation: vi.fn(),
  trackPublicOrder: vi.fn(),
}));

vi.mock("../../lib/order-experience-api", () => orderApi);

beforeEach(() => {
  orderApi.getOrderConfirmation.mockResolvedValue(orderFixture);
  orderApi.trackPublicOrder.mockResolvedValue(orderFixture);
});

describe("customer order experience", () => {
  it("exchanges a secure token and renders payment and fulfilment timelines", async () => {
    render(<OrderConfirmationContent locale="en-IN" token={"a".repeat(43)} />);

    expect(
      screen.getByRole("heading", { name: "Preparing your order details…" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "Order confirmed" }),
    ).toBeInTheDocument();
    expect(orderApi.getOrderConfirmation).toHaveBeenCalledWith("a".repeat(43));
    expect(screen.getByRole("heading", { name: "Payment" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Fulfilment" })).toBeInTheDocument();
    expect(screen.getByText("Moonstone Ring")).toBeInTheDocument();
  });

  it("submits exactly one selected tracking verifier", async () => {
    render(<OrderTrackingContent locale="en-IN" />);

    fireEvent.change(screen.getByLabelText("Order number"), {
      target: { value: "ord-2026-abcdef1234" },
    });
    fireEvent.change(screen.getByLabelText("Checkout email"), {
      target: { value: "CUSTOMER@EXAMPLE.TEST" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Track order" }));

    await waitFor(() =>
      expect(orderApi.trackPublicOrder).toHaveBeenCalledWith({
        email: "customer@example.test",
        orderNumber: "ORD-2026-ABCDEF1234",
      }),
    );
    expect(
      await screen.findByRole("heading", { name: "Your order journey" }),
    ).toBeInTheDocument();
  });

  it("shows the generic verification error without exposing order data", async () => {
    orderApi.trackPublicOrder.mockRejectedValue(
      new Error("Order details could not be verified."),
    );
    render(<OrderTrackingContent locale="en-IN" />);

    fireEvent.change(screen.getByLabelText("Order number"), {
      target: { value: "ORD-2026-ABCDEF1234" },
    });
    fireEvent.change(screen.getByLabelText("Checkout email"), {
      target: { value: "wrong@example.test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Track order" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Order details could not be verified.",
    );
    expect(screen.queryByText("Moonstone Ring")).not.toBeInTheDocument();
  });
});
