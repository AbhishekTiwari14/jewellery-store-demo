import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { HomepageHeroSlide } from "../../lib/homepage-hero";
import { HeroCarousel } from "./hero-carousel";

const slides: readonly HomepageHeroSlide[] = [
  {
    alt: "A gold ring",
    ctaLabel: "Explore rings",
    description: "A sculptural signature.",
    eyebrow: "The signature",
    href: "/collections/rings",
    id: "one",
    image: "https://images.example.test/ring.jpg",
    secondaryCtaLabel: "Search the edit",
    secondaryHref: "/search",
    title: "Quiet forms.",
  },
  {
    alt: "A gold necklace",
    ctaLabel: "View necklace",
    description: "A fine everyday chain.",
    eyebrow: "Most loved",
    href: "/products/gold-necklace",
    id: "two",
    image: "https://images.example.test/necklace.jpg",
    title: "Light in motion.",
  },
  {
    alt: "Gold earrings",
    ctaLabel: "View earrings",
    href: "/products/gold-earrings",
    id: "three",
    image: "https://images.example.test/earrings.jpg",
    title: "An evening detail.",
  },
];

function mockMotionPreference(matches: boolean) {
  const mediaQueryList: MediaQueryList = {
    addEventListener: vi.fn(),
    addListener: vi.fn(),
    dispatchEvent: vi.fn(() => true),
    matches,
    media: "(prefers-reduced-motion: reduce)",
    onchange: null,
    removeEventListener: vi.fn(),
    removeListener: vi.fn(),
  };

  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: () => mediaQueryList,
  });
}

function expectActiveSlide(label: string) {
  expect(screen.getByRole("group", { name: label })).toHaveAttribute(
    "aria-hidden",
    "false",
  );
}

describe("HeroCarousel", () => {
  beforeEach(() => {
    mockMotionPreference(false);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders the first image eagerly and supports controls, dots and keyboard", () => {
    render(<HeroCarousel demoMode slides={slides} />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Quiet forms.",
    );
    expect(screen.getByAltText("A gold ring")).toHaveAttribute(
      "loading",
      "eager",
    );
    expect(screen.getByAltText("A gold necklace")).toHaveAttribute(
      "loading",
      "lazy",
    );
    expect(screen.getByRole("link", { name: /explore rings/i })).toHaveAttribute(
      "href",
      "/collections/rings",
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Show next hero slide" }),
    );
    expectActiveSlide("2 of 3");
    expect(screen.getByRole("link", { name: /view necklace/i })).toHaveAttribute(
      "href",
      "/products/gold-necklace",
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Show slide 3: An evening detail.",
      }),
    );
    expectActiveSlide("3 of 3");

    fireEvent.keyDown(
      screen.getByRole("region", { name: "Featured jewellery" }),
      { key: "ArrowLeft" },
    );
    expectActiveSlide("2 of 3");
  });

  it("keeps slide content and layout when a configured image fails", () => {
    const { container } = render(<HeroCarousel demoMode={false} slides={slides.slice(0, 1)} />);
    fireEvent.error(screen.getByAltText("A gold ring"));
    expect(screen.getByRole("heading", { name: "Quiet forms." })).toBeVisible();
    expect(container.querySelector(".hero-carousel__placeholder")).not.toBeNull();
    expect(screen.queryByAltText("A gold ring")).not.toBeInTheDocument();
  });

  it("autoplays, pauses on interaction and resumes with a fresh delay", () => {
    vi.useFakeTimers();
    render(<HeroCarousel demoMode={false} slides={slides} />);
    const carousel = screen.getByRole("region", { name: "Featured jewellery" });

    fireEvent.mouseEnter(carousel);
    act(() => vi.advanceTimersByTime(6_500));
    expectActiveSlide("1 of 3");

    fireEvent.mouseLeave(carousel);
    act(() => vi.advanceTimersByTime(6_000));
    expectActiveSlide("2 of 3");

    fireEvent.pointerDown(carousel, { clientX: 260, pointerType: "touch" });
    fireEvent.pointerUp(carousel, { clientX: 160, pointerType: "touch" });
    expectActiveSlide("3 of 3");
  });

  it("does not autoplay when reduced motion is requested", () => {
    vi.useFakeTimers();
    mockMotionPreference(true);
    render(<HeroCarousel demoMode={false} slides={slides} />);

    act(() => vi.advanceTimersByTime(12_000));
    expectActiveSlide("1 of 3");
  });

  it("honours disabled autoplay and a configured interval", () => {
    vi.useFakeTimers();
    const { rerender } = render(
      <HeroCarousel autoplay={false} demoMode={false} slides={slides} />,
    );

    act(() => vi.advanceTimersByTime(10_000));
    expectActiveSlide("1 of 3");

    rerender(
      <HeroCarousel
        autoplay
        demoMode={false}
        intervalMs={5_000}
        slides={slides}
      />,
    );
    act(() => vi.advanceTimersByTime(5_000));
    expectActiveSlide("2 of 3");
  });
});
