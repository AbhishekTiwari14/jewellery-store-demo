import type {
  AnalyticsEventName,
  AnalyticsProperties,
} from "@jewellery/analytics";

export type AnalyticsForwardingEvent = Readonly<{
  distinctId: string;
  eventId: string;
  name: AnalyticsEventName;
  occurredAt: Date;
  properties: AnalyticsProperties;
}>;

export interface AnalyticsForwarder {
  track(event: AnalyticsForwardingEvent): Promise<void>;
}

export class MixpanelNodeAdapter implements AnalyticsForwarder {
  public constructor(
    private readonly token: string,
    private readonly request: typeof fetch = fetch,
  ) {}

  public async track(event: AnalyticsForwardingEvent): Promise<void> {
    const response = await this.request("https://api.mixpanel.com/track", {
      body: JSON.stringify([
        {
          event: event.name,
          properties: {
            ...event.properties,
            $insert_id: event.eventId,
            distinct_id: event.distinctId,
            time: Math.floor(event.occurredAt.getTime() / 1_000),
            token: this.token,
          },
        },
      ]),
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      method: "POST",
      signal: AbortSignal.timeout(5_000),
    });

    if (!response.ok) {
      throw new Error(`Mixpanel tracking returned HTTP ${response.status}.`);
    }
  }
}
