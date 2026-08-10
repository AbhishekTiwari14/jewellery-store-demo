import type { AdminAuthenticatedPrincipal } from "../services/admin-auth-service.js";

type RequestInputLocation = "body" | "params" | "query";
type ValidatedRequestInput = Partial<Record<RequestInputLocation, unknown>>;

declare global {
  namespace Express {
    interface Request {
      adminPrincipal?: AdminAuthenticatedPrincipal;
      validatedInput?: ValidatedRequestInput;
    }
  }
}

export {};
