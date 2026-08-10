import { ANALYTICS_EVENT_NAMES } from "@jewellery/analytics";
import { describe, expect, it, vi } from "vitest";

import {
  ANALYTICS_CONSENT_KEY,
  BrowserAnalytics,
} from "./browser-analytics";

class MemoryStorage implements Pick<Storage, "getItem" | "removeItem" | "setItem"> {
  public readonly values = new Map<string, string>();
  public getItem(key: string): string | null { return this.values.get(key) ?? null; }
  public removeItem(key: string): void { this.values.delete(key); }
  public setItem(key: string, value: string): void { this.values.set(key, value); }
}

describe("BrowserAnalytics", () => {
  it("does not create identifiers or send events without consent", async () => {
    const localStorage = new MemoryStorage();
    const sessionStorage = new MemoryStorage();
    const firstPartyTransport = vi.fn().mockResolvedValue(undefined);
    const tracker = new BrowserAnalytics({
      firstPartyTransport,
      localStorage,
      randomUuid: () => "9f1522d4-29d7-4c08-af84-8aa0a3808498",
      sessionStorage,
    });

    await expect(
      tracker.track(ANALYTICS_EVENT_NAMES.STORE_VIEWED, { path: "/" }),
    ).resolves.toBe(false);
    expect(firstPartyTransport).not.toHaveBeenCalled();
    expect(localStorage.values.size).toBe(0);
    expect(sessionStorage.values.size).toBe(0);
  });

  it("sends first-party and optional Mixpanel events only after opt-in", async () => {
    const localStorage = new MemoryStorage();
    const sessionStorage = new MemoryStorage();
    const firstPartyTransport = vi.fn().mockResolvedValue(undefined);
    const mixpanelTransport = vi.fn().mockResolvedValue(undefined);
    const identifiers = [
      "9f1522d4-29d7-4c08-af84-8aa0a3808498",
      "8c14c6d7-f43e-4fc5-93bf-09bddf89bcc2",
      "71c47b0f-f25e-40d6-a7ea-41a0dce16fab",
    ];
    const tracker = new BrowserAnalytics({
      firstPartyTransport,
      localStorage,
      mixpanelTransport,
      randomUuid: () => identifiers.shift() ?? crypto.randomUUID(),
      sessionStorage,
    });
    tracker.accept();

    await expect(
      tracker.track(ANALYTICS_EVENT_NAMES.STORE_VIEWED, { path: "/rings" }),
    ).resolves.toBe(true);

    expect(localStorage.getItem(ANALYTICS_CONSENT_KEY)).toBe("accepted");
    expect(firstPartyTransport).toHaveBeenCalledTimes(1);
    expect(mixpanelTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        anonymousId: "9f1522d4-29d7-4c08-af84-8aa0a3808498",
        name: "Store Viewed",
        properties: { path: "/rings" },
        sessionId: "71c47b0f-f25e-40d6-a7ea-41a0dce16fab",
      }),
    );
  });

  it("persists decline and keeps all transports disabled", async () => {
    const localStorage = new MemoryStorage();
    const firstPartyTransport = vi.fn().mockResolvedValue(undefined);
    const tracker = new BrowserAnalytics({
      firstPartyTransport,
      localStorage,
      sessionStorage: new MemoryStorage(),
    });
    tracker.decline();

    await tracker.track(ANALYTICS_EVENT_NAMES.CART_VIEWED, { itemCount: 0 });

    expect(localStorage.getItem(ANALYTICS_CONSENT_KEY)).toBe("declined");
    expect(firstPartyTransport).not.toHaveBeenCalled();
  });
});
