import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { brandFixture } from "../test/brand-fixture";
import { StorefrontHeader } from "./storefront-header";

describe("StorefrontHeader", () => {
  it("opens the mobile menu, moves focus, and closes on Escape", async () => {
    const user = userEvent.setup();
    render(<StorefrontHeader brand={brandFixture} />);
    const menuButton = screen.getByRole("button", { name: "Open navigation" });

    await user.click(menuButton);

    const mobileNavigation = screen.getByRole("navigation", {
      name: "Mobile navigation",
    });
    const homeLink = within(mobileNavigation).getByRole("link", { name: "Home" });

    expect(menuButton).toHaveAttribute("aria-expanded", "true");
    expect(homeLink).toHaveFocus();

    await user.keyboard("{Escape}");

    expect(
      screen.getByRole("button", { name: "Open navigation" }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(menuButton).toHaveFocus();
  });
});
