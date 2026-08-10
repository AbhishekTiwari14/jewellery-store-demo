import {
  adminLogoutResultSchema,
  adminOverviewSchema,
  adminRevokeOtherSessionsResultSchema,
  adminSessionViewSchema,
  apiSuccessUnknownSchema,
  type AdminLoginBody,
  type AdminLogoutResult,
  type AdminOverview,
  type AdminRevokeOtherSessionsResult,
  type AdminSessionView,
} from "@jewellery/contracts";

const localApiUrl = "http://localhost:4000";

export class AdminApiError extends Error {
  public readonly statusCode?: number;

  public constructor(
    message: string,
    options: Readonly<{ cause?: unknown; statusCode?: number }> = {},
  ) {
    super(message, { cause: options.cause });
    this.name = "AdminApiError";
    if (options.statusCode !== undefined) this.statusCode = options.statusCode;
  }
}

type RuntimeSchema<TOutput> = Readonly<{
  parse: (input: unknown) => TOutput;
}>;

function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL;

  if (configured === undefined && process.env.NODE_ENV === "production") {
    throw new AdminApiError(
      "NEXT_PUBLIC_API_URL must be configured for the production admin app.",
    );
  }

  try {
    const url = new URL(configured ?? localApiUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error();
    return url.origin;
  } catch (error: unknown) {
    throw new AdminApiError("NEXT_PUBLIC_API_URL must be a valid HTTP URL.", {
      cause: error,
    });
  }
}

async function requestAdminApi<TOutput>(
  path: string,
  schema: RuntimeSchema<TOutput>,
  init: RequestInit = {},
): Promise<TOutput> {
  let response: Response;

  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      ...init,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
        ...init.headers,
      },
      signal: AbortSignal.timeout(8_000),
    });
  } catch (error: unknown) {
    throw new AdminApiError("The admin app could not reach its API.", {
      cause: error,
    });
  }

  if (!response.ok) {
    throw new AdminApiError(
      response.status === 401
        ? "Your admin session is not active."
        : `The admin API returned HTTP ${response.status}.`,
      { statusCode: response.status },
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error: unknown) {
    throw new AdminApiError("The admin API response was not valid JSON.", {
      cause: error,
    });
  }

  const envelope = apiSuccessUnknownSchema.safeParse(payload);
  if (!envelope.success) {
    throw new AdminApiError("The admin API returned an invalid response.", {
      cause: envelope.error,
    });
  }

  try {
    return schema.parse(envelope.data.data);
  } catch (error: unknown) {
    throw new AdminApiError("The admin API returned an invalid response.", {
      cause: error,
    });
  }
}

export function loginAdmin(input: AdminLoginBody): Promise<AdminSessionView> {
  return requestAdminApi("/api/v1/admin/auth/login", adminSessionViewSchema, {
    body: JSON.stringify(input),
    method: "POST",
  });
}

export function getAdminSession(): Promise<AdminSessionView> {
  return requestAdminApi("/api/v1/admin/auth/session", adminSessionViewSchema);
}

export function getAdminOverview(): Promise<AdminOverview> {
  return requestAdminApi("/api/v1/admin/overview", adminOverviewSchema);
}

export function logoutAdmin(): Promise<AdminLogoutResult> {
  return requestAdminApi(
    "/api/v1/admin/auth/logout",
    adminLogoutResultSchema,
    { body: "{}", method: "POST" },
  );
}

export function rotateAdminSession(): Promise<AdminSessionView> {
  return requestAdminApi(
    "/api/v1/admin/auth/rotate",
    adminSessionViewSchema,
    { body: "{}", method: "POST" },
  );
}

export function revokeOtherAdminSessions(): Promise<AdminRevokeOtherSessionsResult> {
  return requestAdminApi(
    "/api/v1/admin/auth/sessions/revoke-others",
    adminRevokeOtherSessionsResultSchema,
    { body: "{}", method: "POST" },
  );
}
