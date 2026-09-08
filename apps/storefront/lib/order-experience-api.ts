import {
  apiSuccessUnknownSchema,
  orderConfirmationBodySchema,
  publicOrderExperienceSchema,
  publicOrderTrackingBodySchema,
  type PublicOrderExperience,
  type PublicOrderTrackingBody,
} from "@jewellery/contracts";

import { getPublicApiBaseUrl, PublicApiError } from "./public-api-client";

type RuntimeSchema<TOutput> = Readonly<{
  parse: (input: unknown) => TOutput;
}>;

function apiFailureMessage(payload: unknown): string | undefined {
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("error" in payload) ||
    typeof payload.error !== "object" ||
    payload.error === null ||
    !("message" in payload.error) ||
    typeof payload.error.message !== "string"
  ) {
    return undefined;
  }

  return payload.error.message;
}

async function postOrderRequest<TOutput>(
  path: "/api/v1/orders/confirmation" | "/api/v1/orders/track",
  body: unknown,
  schema: RuntimeSchema<TOutput>,
): Promise<TOutput> {
  let response: Response;

  try {
    response = await fetch(`${getPublicApiBaseUrl()}${path}`, {
      body: JSON.stringify(body),
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      method: "POST",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error: unknown) {
    throw new PublicApiError("The order service could not be reached.", {
      cause: error,
    });
  }

  let payload: unknown;

  try {
    payload = await response.json();
  } catch (error: unknown) {
    throw new PublicApiError("The order service response was not valid JSON.", {
      cause: error,
      statusCode: response.status,
    });
  }

  if (!response.ok) {
    throw new PublicApiError(
      apiFailureMessage(payload) ?? "Order details could not be verified.",
      { statusCode: response.status },
    );
  }

  const envelope = apiSuccessUnknownSchema.safeParse(payload);

  if (!envelope.success) {
    throw new PublicApiError("The order response was not successful.");
  }

  try {
    return schema.parse(envelope.data.data);
  } catch (error: unknown) {
    throw new PublicApiError("The order response did not match its contract.", {
      cause: error,
    });
  }
}

export function getOrderConfirmation(token: string): Promise<PublicOrderExperience> {
  const body = orderConfirmationBodySchema.parse({ token });
  return postOrderRequest(
    "/api/v1/orders/confirmation",
    body,
    publicOrderExperienceSchema,
  );
}

export function trackPublicOrder(
  input: PublicOrderTrackingBody,
): Promise<PublicOrderExperience> {
  const body = publicOrderTrackingBodySchema.parse(input);
  return postOrderRequest(
    "/api/v1/orders/track",
    body,
    publicOrderExperienceSchema,
  );
}
