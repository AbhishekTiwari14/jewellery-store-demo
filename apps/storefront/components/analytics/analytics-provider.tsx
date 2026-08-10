"use client";

import {
  ANALYTICS_EVENT_NAMES,
  type ClientAnalyticsEventName,
  type ClientAnalyticsProperties,
} from "@jewellery/analytics";
import { usePathname } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import { submitClientAnalyticsEvent } from "../../lib/analytics-api";
import {
  BrowserAnalytics,
  createMixpanelBrowserTransport,
  type AnalyticsConsent,
} from "../../lib/browser-analytics";

type Track = <TName extends ClientAnalyticsEventName>(
  name: TName,
  properties: ClientAnalyticsProperties<TName>,
) => void;
const AnalyticsContext = createContext<Track | undefined>(undefined);

export function AnalyticsProvider({
  analyticsEnabled,
  children,
  mixpanelToken,
}: Readonly<{
  analyticsEnabled: boolean;
  children: ReactNode;
  mixpanelToken?: string;
}>) {
  const pathname = usePathname();
  const tracker = useRef<BrowserAnalytics | null>(null);
  const [consent, setConsent] = useState<AnalyticsConsent>("unknown");

  useEffect(() => {
    if (!analyticsEnabled) return;
    const instance = new BrowserAnalytics({
      firstPartyTransport: async (input) => {
        await submitClientAnalyticsEvent(input);
      },
      localStorage: window.localStorage,
      ...(mixpanelToken === undefined || mixpanelToken.trim() === ""
        ? {}
        : { mixpanelTransport: createMixpanelBrowserTransport(mixpanelToken) }),
      sessionStorage: window.sessionStorage,
    });
    tracker.current = instance;
    queueMicrotask(() => setConsent(instance.getConsent()));
  }, [analyticsEnabled, mixpanelToken]);

  const track = useCallback<Track>((name, properties) => {
    tracker.current?.track(name, properties).catch((error: unknown) => {
      console.error("Consent-gated analytics tracking failed.", error);
    });
  }, []);

  useEffect(() => {
    if (consent !== "accepted") return;
    const width = window.innerWidth;
    const device = width < 768 ? "mobile" : width < 1100 ? "tablet" : "desktop";
    const campaignSource = new URLSearchParams(window.location.search).get("utm_source");
    let source = campaignSource ?? "direct";
    if (campaignSource === null && document.referrer !== "") {
      try {
        const referrer = new URL(document.referrer);
        source = referrer.origin === window.location.origin ? "direct" : referrer.hostname;
      } catch (error: unknown) {
        console.warn("Analytics referrer could not be classified.", error);
      }
    }
    track(ANALYTICS_EVENT_NAMES.STORE_VIEWED, { device, path: pathname, source });
  }, [consent, pathname, track]);

  function choose(next: "accepted" | "declined") {
    if (next === "accepted") tracker.current?.accept();
    else tracker.current?.decline();
    setConsent(next);
  }

  return (
    <AnalyticsContext.Provider value={track}>
      {children}
      {analyticsEnabled && consent === "unknown" ? (
        <aside aria-label="Analytics consent" className="consent-banner">
          <div>
            <strong>Help us improve this demonstration store</strong>
            <p>Optional analytics uses anonymous and session identifiers. No contact, address or payment details are collected.</p>
          </div>
          <div>
            <button onClick={() => choose("declined")} type="button">Decline</button>
            <button className="consent-accept" onClick={() => choose("accepted")} type="button">Allow analytics</button>
          </div>
        </aside>
      ) : null}
    </AnalyticsContext.Provider>
  );
}

export function useAnalytics(): Track {
  const track = useContext(AnalyticsContext);
  if (track === undefined) {
    throw new Error("useAnalytics must be used within AnalyticsProvider.");
  }
  return track;
}
