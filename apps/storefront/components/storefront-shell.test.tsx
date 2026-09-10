import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

import { brandFixture } from "../test/brand-fixture";
import { StorefrontShell } from "./storefront-shell";

const merchandising = {
  announcementBar: {
    enabled: true,
    scrolling: false,
    speedSeconds: 30,
    text: "Complimentary insured delivery.",
  },
  promoPopup: {
    delayMs: 4_000,
    enabled: false,
    frequency: "once_per_session",
  },
} as const;

describe("StorefrontShell", () => {
  it("renders configured identity, contact details, and the demo disclosure", () => {
    render(
      <StorefrontShell brand={brandFixture} demoMode merchandising={merchandising}>
        <p>Page content</p>
      </StorefrontShell>,
    );

    expect(screen.getAllByText(brandFixture.name).length).toBeGreaterThan(0);
    expect(screen.getByText("Demonstration store")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: brandFixture.contact.email }),
    ).toHaveAttribute("href", `mailto:${brandFixture.contact.email}`);
    expect(screen.getByRole("main")).toHaveTextContent("Page content");
  });

  it("does not render demo-only messaging when demo mode is disabled", () => {
    render(
      <StorefrontShell brand={brandFixture} demoMode={false} merchandising={merchandising}>
        <p>Production content</p>
      </StorefrontShell>,
    );

    expect(screen.queryByText("Demonstration store")).not.toBeInTheDocument();
    expect(screen.queryByText("Demonstration environment")).not.toBeInTheDocument();
  });
});
