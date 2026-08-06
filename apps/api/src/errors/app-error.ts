import type { AppError as AppErrorContract, ErrorCode } from "@jewellery/contracts";

type AppErrorOptions = Readonly<{
  code: ErrorCode;
  details?: unknown;
  message: string;
  statusCode: number;
}>;

export class AppError extends Error implements AppErrorContract {
  public readonly code: ErrorCode;
  public readonly details?: unknown;
  public readonly statusCode: number;

  public constructor({ code, details, message, statusCode }: AppErrorOptions) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.statusCode = statusCode;

    if (details !== undefined) {
      this.details = details;
    }
  }
}
