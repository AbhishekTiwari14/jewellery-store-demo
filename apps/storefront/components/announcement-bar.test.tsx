import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AnnouncementBar } from "./announcement-bar";

describe("AnnouncementBar", () => {
  it("renders nothing when disabled", () => {
    const { container } = render(
      <AnnouncementBar announcement={{ enabled: false, scrolling: false, speedSeconds: 30, text: "Hidden" }} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("renders a wrapping static announcement with an optional internal link", () => {
    render(
      <AnnouncementBar announcement={{ enabled: true, href: "/collections/rings", scrolling: false, speedSeconds: 30, text: "A considered and intentionally long jewellery announcement for every screen size." }} />,
    );
    expect(screen.getByRole("complementary", { name: "Store announcement" })).toHaveClass("announcement-bar--static");
    expect(screen.getByRole("link")).toHaveAttribute("href", "/collections/rings");
  });

  it.each([
    ["fast", 15],
    ["normal", 30],
    ["slow", 45],
  ])("renders the %s scrolling speed without duplicating accessible text", (_label, speedSeconds) => {
    render(
      <AnnouncementBar announcement={{ enabled: true, scrolling: true, speedSeconds, text: "New collection available" }} />,
    );
    const announcement = screen.getByRole("complementary", { name: "Store announcement" });
    expect(announcement).toHaveClass("announcement-bar--scrolling");
    expect(announcement).toHaveStyle({ "--announcement-duration": `${speedSeconds}s` });
    expect(screen.getAllByText("New collection available")).toHaveLength(2);
    expect(screen.getAllByText("New collection available")[1]?.closest("p")).toHaveAttribute("aria-hidden", "true");
  });
});
