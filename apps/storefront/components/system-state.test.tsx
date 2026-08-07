import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ErrorState, LoadingState } from "./system-state";

describe("storefront system states", () => {
  it("presents a safe error and allows the visitor to retry", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(<ErrorState errorReference="safe-digest" onRetry={onRetry} />);

    expect(
      screen.getByRole("heading", {
        name: "The storefront is temporarily unavailable.",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Reference: safe-digest")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("announces the loading state without exposing decorative skeletons", () => {
    render(<LoadingState />);

    const status = screen.getByRole("status", { name: "Loading storefront" });

    expect(status).toHaveAttribute("aria-busy", "true");
    expect(screen.getByText("Loading storefront…")).toHaveClass("sr-only");
  });
});
