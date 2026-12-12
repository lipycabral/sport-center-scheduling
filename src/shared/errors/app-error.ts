export type ErrorCode =
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "VALIDATION_ERROR"
  | "RATE_LIMITED"
  | "INTERNAL";

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    public readonly status: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new AppError("BAD_REQUEST", 400, message, details);
export const unauthorized = (message = "Authentication required") =>
  new AppError("UNAUTHORIZED", 401, message);
export const forbidden = (message = "Permission denied") =>
  new AppError("FORBIDDEN", 403, message);
export const notFound = (message = "Resource not found") =>
  new AppError("NOT_FOUND", 404, message);
export const conflict = (message: string, details?: unknown) =>
  new AppError("CONFLICT", 409, message, details);
export const validationError = (details: unknown) =>
  new AppError("VALIDATION_ERROR", 422, "Validation failed", details);
export const rateLimited = (message = "Too many requests") =>
  new AppError("RATE_LIMITED", 429, message);
