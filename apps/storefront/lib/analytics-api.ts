import {
  apiSuccessUnknownSchema,
  clientAnalyticsEventResultSchema,
  type ClientAnalyticsEventInput,
  type ClientAnalyticsEventResult,
} from "@jewellery/contracts";

import { getPublicApiBaseUrl, PublicApiError } from "./public-api-client";

export async function submitClientAnalyticsEvent(
  input: ClientAnalyticsEventInput,
): Promise<ClientAnalyticsEventResult> {
  let response: Response;
  try {
    response = await fetch(`${getPublicApiBaseUrl()}/api/v1/analytics/events`, {
      body: JSON.stringify(input),
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      method: "POST",
      signal: AbortSignal.timeout(5_000),
    });
  } catch (error: unknown) {
    throw new PublicApiError("Analytics could not reach the public API.", {
      cause: error,
    });
  }
  if (!response.ok) {
    throw new PublicApiError(`Analytics API returned HTTP ${response.status}.`, {
      statusCode: response.status,
    });
  }
  const envelope = apiSuccessUnknownSchema.parse(await response.json());
  return clientAnalyticsEventResultSchema.parse(envelope.data);
}
