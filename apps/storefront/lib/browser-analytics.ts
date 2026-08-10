import {
  sanitizeClientAnalyticsProperties,
  type ClientAnalyticsEventName,
  type ClientAnalyticsProperties,
} from "@jewellery/analytics";
import type { ClientAnalyticsEventInput } from "@jewellery/contracts";

export const ANALYTICS_CONSENT_KEY = "jewellery_analytics_consent";
const ANONYMOUS_ID_KEY = "jewellery_analytics_anonymous_id";
const SESSION_ID_KEY = "jewellery_analytics_session_id";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type AnalyticsConsent = "accepted" | "declined" | "unknown";
export type AnalyticsEventTransport = (
  input: ClientAnalyticsEventInput,
) => Promise<void>;

type StoragePort = Pick<Storage, "getItem" | "removeItem" | "setItem">;
type BrowserAnalyticsOptions = Readonly<{
  firstPartyTransport: AnalyticsEventTransport;
  localStorage: StoragePort;
  mixpanelTransport?: AnalyticsEventTransport;
  randomUuid?: () => string;
  sessionStorage: StoragePort;
}>;

function readConsent(storage: StoragePort): AnalyticsConsent {
  const value = storage.getItem(ANALYTICS_CONSENT_KEY);
  return value === "accepted" || value === "declined" ? value : "unknown";
}

function identifier(
  storage: StoragePort,
  key: string,
  randomUuid: () => string,
): string {
  const existing = storage.getItem(key);
  if (existing !== null && UUID_PATTERN.test(existing)) return existing;
  const created = randomUuid();
  storage.setItem(key, created);
  return created;
}

export class BrowserAnalytics {
  private consent: AnalyticsConsent;
  private readonly firstPartyTransport: AnalyticsEventTransport;
  private readonly localStorage: StoragePort;
  private readonly mixpanelTransport: AnalyticsEventTransport | undefined;
  private readonly randomUuid: () => string;
  private readonly sessionStorage: StoragePort;

  public constructor(options: BrowserAnalyticsOptions) {
    this.consent = readConsent(options.localStorage);
    this.firstPartyTransport = options.firstPartyTransport;
    this.localStorage = options.localStorage;
    this.mixpanelTransport = options.mixpanelTransport;
    this.randomUuid = options.randomUuid ?? (() => crypto.randomUUID());
    this.sessionStorage = options.sessionStorage;
  }

  public getConsent(): AnalyticsConsent {
    return this.consent;
  }

  public accept(): void {
    this.consent = "accepted";
    this.localStorage.setItem(ANALYTICS_CONSENT_KEY, "accepted");
  }

  public decline(): void {
    this.consent = "declined";
    this.localStorage.setItem(ANALYTICS_CONSENT_KEY, "declined");
    this.localStorage.removeItem(ANONYMOUS_ID_KEY);
    this.sessionStorage.removeItem(SESSION_ID_KEY);
  }

  public async track<TName extends ClientAnalyticsEventName>(
    name: TName,
    properties: ClientAnalyticsProperties<TName>,
  ): Promise<boolean> {
    if (this.consent !== "accepted") return false;
    const input: ClientAnalyticsEventInput = {
      anonymousId: identifier(
        this.localStorage,
        ANONYMOUS_ID_KEY,
        this.randomUuid,
      ),
      eventId: this.randomUuid(),
      name,
      properties: sanitizeClientAnalyticsProperties(name, properties),
      sessionId: identifier(
        this.sessionStorage,
        SESSION_ID_KEY,
        this.randomUuid,
      ),
    };
    await this.firstPartyTransport(input);
    await this.mixpanelTransport?.(input);
    return true;
  }
}

export function createMixpanelBrowserTransport(
  token: string,
  request: typeof fetch = fetch,
): AnalyticsEventTransport {
  return async (input) => {
    const response = await request("https://api.mixpanel.com/track", {
      body: JSON.stringify([
        {
          event: input.name,
          properties: {
            ...input.properties,
            $insert_id: input.eventId,
            distinct_id: input.anonymousId,
            session_id: input.sessionId,
            token,
          },
        },
      ]),
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      method: "POST",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) {
      throw new Error(`Mixpanel browser tracking returned HTTP ${response.status}.`);
    }
  };
}
