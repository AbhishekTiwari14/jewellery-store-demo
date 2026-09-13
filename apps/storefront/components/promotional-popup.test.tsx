import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PromotionalPopup } from "./promotional-popup";

const popup = {
  alt: "The festive jewellery edit",
  delayMs: 2_000,
  enabled: true,
  frequency: "once_per_session",
  href: "/collections/festive",
  image: "https://images.example.test/promotion.webp",
} as const;

describe("PromotionalPopup", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("has zero rendered impact when disabled or missing an image", () => {
    const { container, rerender } = render(
      <PromotionalPopup popup={{ ...popup, enabled: false }} />,
    );
    expect(container).toBeEmptyDOMElement();
    rerender(<PromotionalPopup popup={{ ...popup, image: undefined }} />);
    act(() => vi.runAllTimers());
    expect(container).toBeEmptyDOMElement();
  });

  it("opens after the configured delay, links internally, closes with Escape and restores focus", () => {
    const trigger = document.createElement("button");
    document.body.append(trigger);
    trigger.focus();
    render(<PromotionalPopup popup={popup} />);

    act(() => vi.advanceTimersByTime(1_999));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByRole("dialog", { name: popup.alt })).toBeVisible();
    expect(screen.getByRole("button", { name: "Close promotion" })).toHaveFocus();
    expect(screen.getByRole("link", { name: popup.alt })).toHaveAttribute("href", popup.href);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    trigger.remove();
  });

  it.each([0, 2_000, 5_000] as const)(
    "honours the %d millisecond delay option",
    (delayMs) => {
      render(
        <PromotionalPopup
          popup={{ ...popup, delayMs, frequency: "always" }}
        />,
      );
      if (delayMs > 0) {
        act(() => vi.advanceTimersByTime(delayMs - 1));
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      }
      act(() => vi.advanceTimersByTime(delayMs === 0 ? 0 : 1));
      expect(screen.getByRole("dialog")).toBeVisible();
    },
  );

  it("shows every-visit campaigns after remount but not again during the same mounted visit", () => {
    const everyVisit = { ...popup, delayMs: 0, frequency: "always" as const };
    const view = render(<PromotionalPopup popup={everyVisit} />);
    act(() => vi.runAllTimers());
    fireEvent.click(screen.getByRole("button", { name: "Close promotion" }));
    view.rerender(<PromotionalPopup popup={everyVisit} />);
    act(() => vi.runAllTimers());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    view.unmount();
    render(<PromotionalPopup popup={everyVisit} />);
    act(() => vi.runAllTimers());
    expect(screen.getByRole("dialog")).toBeVisible();
  });

  it("records once-per-session and once-per-day campaigns", () => {
    const first = render(<PromotionalPopup popup={{ ...popup, delayMs: 0 }} />);
    act(() => vi.runAllTimers());
    expect(screen.getByRole("dialog")).toBeVisible();
    first.unmount();
    render(<PromotionalPopup popup={{ ...popup, delayMs: 0 }} />);
    act(() => vi.runAllTimers());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    window.sessionStorage.clear();
    const daily = { ...popup, delayMs: 0, frequency: "once_per_day" as const };
    const dailyView = render(<PromotionalPopup popup={daily} />);
    act(() => vi.runAllTimers());
    expect(screen.getByRole("dialog")).toBeVisible();
    dailyView.unmount();
    render(<PromotionalPopup popup={daily} />);
    act(() => vi.runAllTimers());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("continues safely when browser storage is unavailable", () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Storage blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage blocked");
    });
    render(<PromotionalPopup popup={{ ...popup, delayMs: 0 }} />);
    act(() => vi.runAllTimers());

    expect(screen.getByRole("dialog")).toBeVisible();
    expect(console.warn).toHaveBeenCalled();
  });

  it("continues safely when reading the browser storage property itself throws", () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
      throw new Error("Storage access denied");
    });
    render(<PromotionalPopup popup={{ ...popup, delayMs: 0 }} />);
    act(() => vi.runAllTimers());
    expect(screen.getByRole("dialog")).toBeVisible();
    expect(console.warn).toHaveBeenCalled();
  });

  it("closes safely when the promotional image fails", () => {
    render(<PromotionalPopup popup={{ ...popup, delayMs: 0 }} />);
    act(() => vi.runAllTimers());
    fireEvent.error(screen.getByRole("img", { name: popup.alt }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
