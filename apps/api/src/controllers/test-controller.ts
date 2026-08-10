import { ERROR_CODES } from "@jewellery/contracts";
import type { NextFunction, Request, Response } from "express";

import { AppError } from "../errors/app-error.js";
import { readAdminSessionToken } from "../lib/admin-session-cookie.js";
import {
  AdminRepository,
  hashOpaqueSessionToken,
} from "../repositories/admin-repository.js";

const adminRepository = new AdminRepository();

function requireAdminToken(request: Request): string {
  const token = readAdminSessionToken(request);
  if (token === undefined) {
    throw new AppError({
      code: ERROR_CODES.UNAUTHORIZED,
      message: "A test admin session is required.",
      statusCode: 401,
    });
  }
  return token;
}

export async function expireCurrentAdminSession(
  request: Request,
  response: Response,
): Promise<void> {
  const changed = await adminRepository.expireSessionForTesting(
    hashOpaqueSessionToken(requireAdminToken(request)),
    new Date(Date.now() - 1_000),
  );
  response.status(200).json({ data: { changed }, success: true });
}

export async function revokeCurrentAdminSession(
  request: Request,
  response: Response,
): Promise<void> {
  const changed = await adminRepository.revokeSessionForTesting(
    hashOpaqueSessionToken(requireAdminToken(request)),
    new Date(),
  );
  response.status(200).json({ data: { changed }, success: true });
}

export async function throwIntentionalAppError(
  _request: Request,
  _response: Response,
  _next: NextFunction,
): Promise<void> {
  await Promise.resolve();

  throw new AppError({
    code: ERROR_CODES.CONFLICT,
    details: { reason: "intentional-test-error" },
    message: "Intentional AppError for middleware verification.",
    statusCode: 409,
  });
}
