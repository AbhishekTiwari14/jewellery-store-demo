import {
  guestCheckoutBodySchema,
  guestCheckoutResultSchema,
  type GuestCheckoutBody,
  type GuestCheckoutResult,
  razorpayCheckoutVerificationBodySchema,
  type RazorpayCheckoutVerificationBody,
} from "@jewellery/contracts";

import { getPublicApiBaseUrl, PublicApiError } from "./public-api-client";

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

export async function verifyRazorpayCheckout(input: RazorpayCheckoutVerificationBody): Promise<GuestCheckoutResult> {
  const body = razorpayCheckoutVerificationBodySchema.parse(input);
  let response: Response;
  try {
    response = await fetch(`${getPublicApiBaseUrl()}/api/v1/checkout/razorpay/verify`, { body: JSON.stringify(body), credentials: "include", headers: { Accept: "application/json", "Content-Type": "application/json" }, method: "POST", signal: AbortSignal.timeout(15_000) });
  } catch (error: unknown) {
    throw new PublicApiError("Razorpay verification could not be reached.", { cause: error });
  }
  const payload: unknown = await response.json();
  if (!response.ok) throw new PublicApiError(apiFailureMessage(payload) ?? `Payment verification returned HTTP ${response.status}.`, { statusCode: response.status });
  if (typeof payload !== "object" || payload === null || !("data" in payload)) throw new PublicApiError("Payment verification response was not successful.");
  return guestCheckoutResultSchema.parse(payload.data);
}

export async function submitGuestCheckout(
  input: GuestCheckoutBody,
): Promise<GuestCheckoutResult> {
  const body = guestCheckoutBodySchema.parse(input);
  let response: Response;

  try {
    response = await fetch(`${getPublicApiBaseUrl()}/api/v1/checkout`, {
      body: JSON.stringify(body),
      credentials: "include",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      method: "POST",
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error: unknown) {
    throw new PublicApiError("The checkout service could not be reached.", {
      cause: error,
    });
  }

  let payload: unknown;

  try {
    payload = await response.json();
  } catch (error: unknown) {
    throw new PublicApiError("The checkout response was not valid JSON.", {
      cause: error,
      statusCode: response.status,
    });
  }

  if (!response.ok) {
    throw new PublicApiError(
      apiFailureMessage(payload) ??
        `The checkout service returned HTTP ${response.status}.`,
      { statusCode: response.status },
    );
  }

  if (
    typeof payload !== "object" ||
    payload === null ||
    !("success" in payload) ||
    payload.success !== true ||
    !("data" in payload)
  ) {
    throw new PublicApiError("The checkout response was not successful.");
  }

  try {
    return guestCheckoutResultSchema.parse(payload.data);
  } catch (error: unknown) {
    throw new PublicApiError(
      "The checkout response did not match its contract.",
      { cause: error },
    );
  }
}
