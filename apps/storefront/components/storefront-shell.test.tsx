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
  floatingContact: { contact: "+919000000002", enabled: false, type: "whatsapp" },
  storeMode: "normal",
  storeNotice: { enabled: false, message: "" },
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

  it("shows one configured notice and a floating WhatsApp link only when enabled", () => {
    render(<StorefrontShell brand={brandFixture} demoMode={false} merchandising={{
      ...merchandising,
      floatingContact: { contact: "+919876543210", defaultMessage: "Please help", enabled: true, type: "whatsapp" },
      storeMode: "catalogue",
      storeNotice: { enabled: true, message: "Appointments available this week." },
    }}><p>Catalogue</p></StorefrontShell>);
    expect(screen.getByText(/Catalogue mode: browse and enquire/)).toBeVisible();
    expect(screen.getByText("Appointments available this week.")).toBeVisible();
    expect(screen.getByRole("link", { name: "Chat on WhatsApp" })).toHaveAttribute("href", "https://wa.me/919876543210?text=Please%20help");
  });
});
