import type { Request, Response } from "express";

export const ADMIN_SESSION_COOKIE_NAME = "jewellery_admin_session";

export function readAdminSessionToken(request: Request): string | undefined {
  const cookieHeader = request.headers.cookie;

  if (cookieHeader === undefined) return undefined;

  for (const cookie of cookieHeader.split(";")) {
    const separatorIndex = cookie.indexOf("=");

    if (separatorIndex < 0) continue;

    if (cookie.slice(0, separatorIndex).trim() === ADMIN_SESSION_COOKIE_NAME) {
      return cookie.slice(separatorIndex + 1).trim();
    }
  }

  return undefined;
}

export function setAdminSessionCookie(
  response: Response,
  opaqueToken: string,
  expiresAt: Date,
): void {
  response.cookie(ADMIN_SESSION_COOKIE_NAME, opaqueToken, {
    expires: expiresAt,
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: true,
  });
}

export function clearAdminSessionCookie(response: Response): void {
  response.clearCookie(ADMIN_SESSION_COOKIE_NAME, {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: true,
  });
}
