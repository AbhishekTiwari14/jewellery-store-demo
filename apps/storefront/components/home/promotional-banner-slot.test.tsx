import type { PromotionalBannerConfiguration } from "@jewellery/config";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PromotionalBannerSlot } from "./promotional-banner-slot";

const banners: readonly PromotionalBannerConfiguration[] = [
  {
    alt: "Second campaign",
    desktopImage: "https://images.example.test/second.webp",
    enabled: true,
    href: "/products/moonstone-ring",
    id: "second",
    mobileImage: "https://images.example.test/second-mobile.webp",
    order: 5,
    placement: "after_hero",
  },
  {
    alt: "First campaign",
    desktopImage: "https://images.example.test/first.webp",
    enabled: true,
    id: "first",
    order: 1,
    placement: "after_hero",
  },
  {
    alt: "Disabled campaign",
    desktopImage: "https://images.example.test/disabled.webp",
    enabled: false,
    id: "disabled",
    order: 0,
    placement: "after_hero",
  },
  {
    alt: "Other placement",
    desktopImage: "https://images.example.test/other.webp",
    enabled: true,
    id: "other",
    order: 2,
    placement: "after_new_arrivals",
  },
];

describe("PromotionalBannerSlot", () => {
  it("renders nothing when the placement has no enabled banners", () => {
    const { container } = render(
      <PromotionalBannerSlot banners={banners} placement="after_best_sellers" />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("renders matching banners in persisted order with responsive artwork", () => {
    render(<PromotionalBannerSlot banners={banners} placement="after_hero" />);

    const images = screen.getAllByRole("img");
    expect(images.map((image) => image.getAttribute("alt"))).toEqual([
      "First campaign",
      "Second campaign",
    ]);
    expect(images[0]).toHaveAttribute("loading", "lazy");
    expect(screen.getByRole("link", { name: "Second campaign" })).toHaveAttribute(
      "href",
      "/products/moonstone-ring",
    );
    expect(document.querySelector("source")).toHaveAttribute(
      "srcset",
      "https://images.example.test/second-mobile.webp",
    );
    expect(screen.queryByAltText("Disabled campaign")).not.toBeInTheDocument();
    expect(screen.queryByAltText("Other placement")).not.toBeInTheDocument();
  });
});
