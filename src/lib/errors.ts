// Application error type + constructors. Lives apart from the HTTP layer so
// services and providers can throw typed errors without importing auth/next.

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const unauthorized = () => new ApiError(401, "unauthorized", "Authentication required");
export const forbidden = () =>
  new ApiError(403, "forbidden", "You do not have access to this resource");
export const notFound = (what = "Resource") => new ApiError(404, "not_found", `${what} not found`);
export const badRequest = (message: string, details?: unknown) =>
  new ApiError(400, "bad_request", message, details);
export const tooManyRequests = () =>
  new ApiError(429, "rate_limited", "Too many requests, slow down");
