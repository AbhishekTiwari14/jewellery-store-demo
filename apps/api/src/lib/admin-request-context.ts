import type { Request } from "express";

import type { AdminRequestContext } from "../services/admin-auth-service.js";

export function getAdminRequestContext(request: Request): AdminRequestContext {
  const requestId =
    typeof request.id === "string" || typeof request.id === "number"
      ? String(request.id)
      : "request-id-unavailable";

  return {
    ipAddress: request.ip ?? request.socket.remoteAddress ?? "unknown",
    requestId,
    userAgent: request.get("user-agent") ?? "unknown",
  };
}
