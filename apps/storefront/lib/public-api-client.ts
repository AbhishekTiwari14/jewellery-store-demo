import { apiSuccessUnknownSchema } from "@jewellery/contracts";

const localApiUrl = "http://localhost:4000";

type PublicApiErrorOptions = Readonly<{
  cause?: unknown;
  statusCode?: number;
}>;

export class PublicApiError extends Error {
  public readonly statusCode?: number;

  public constructor(message: string, options: PublicApiErrorOptions = {}) {
    super(message, { cause: options.cause });
    this.name = "PublicApiError";

    if (options.statusCode !== undefined) {
      this.statusCode = options.statusCode;
    }
  }
}

type RuntimeSchema<TOutput> = Readonly<{
  parse: (input: unknown) => TOutput;
}>;

type PublicApiFetchOptions = Readonly<{
  revalidateSeconds?: number;
}>;

export function getPublicApiBaseUrl(): string {
  const configuredUrl = process.env.NEXT_PUBLIC_API_URL;

  if (configuredUrl === undefined && process.env.NODE_ENV === "production") {
    throw new PublicApiError(
      "NEXT_PUBLIC_API_URL must be configured for the production storefront.",
    );
  }

  let apiUrl: URL;

  try {
    apiUrl = new URL(configuredUrl ?? localApiUrl);
  } catch (error: unknown) {
    throw new PublicApiError(
      "NEXT_PUBLIC_API_URL must be a valid absolute URL.",
      { cause: error },
    );
  }

  if (apiUrl.protocol !== "http:" && apiUrl.protocol !== "https:") {
    throw new PublicApiError(
      "NEXT_PUBLIC_API_URL must use HTTP or HTTPS.",
    );
  }

  return apiUrl.origin;
}

export async function fetchPublicApi<TOutput>(
  path: string,
  dataSchema: RuntimeSchema<TOutput>,
  options: PublicApiFetchOptions = {},
): Promise<TOutput> {
  if (!path.startsWith("/api/v1/")) {
    throw new PublicApiError("Public API paths must remain under /api/v1/.");
  }

  let response: Response;
  const cacheOptions =
    options.revalidateSeconds === undefined
      ? ({ cache: "no-store" } as const)
      : ({ next: { revalidate: options.revalidateSeconds } } as const);

  try {
    response = await fetch(`${getPublicApiBaseUrl()}${path}`, {
      ...cacheOptions,
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error: unknown) {
    throw new PublicApiError(
      "The storefront could not reach its public API.",
      { cause: error },
    );
  }

  if (!response.ok) {
    throw new PublicApiError(`The public API returned HTTP ${response.status}.`, {
      statusCode: response.status,
    });
  }

  let payload: unknown;

  try {
    payload = await response.json();
  } catch (error: unknown) {
    throw new PublicApiError("The public API response was not valid JSON.", {
      cause: error,
    });
  }

  const result = apiSuccessUnknownSchema.safeParse(payload);

  if (!result.success) {
    throw new PublicApiError(
      "The public API response did not match the public contract.",
      { cause: result.error },
    );
  }

  try {
    return dataSchema.parse(result.data.data);
  } catch (error: unknown) {
    throw new PublicApiError(
      "The public API response did not match the public contract.",
      { cause: error },
    );
  }
}
