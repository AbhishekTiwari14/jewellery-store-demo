type RequestInputLocation = "body" | "params" | "query";
type ValidatedRequestInput = Partial<Record<RequestInputLocation, unknown>>;

declare global {
  namespace Express {
    interface Request {
      validatedInput?: ValidatedRequestInput;
    }
  }
}

export {};
