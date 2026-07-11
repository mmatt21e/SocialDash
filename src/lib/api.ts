import { NextResponse } from "next/server";
import { ZodError, type ZodSchema } from "zod";
import { randomUUID } from "crypto";
import { logger } from "@/lib/logger";
import { auth } from "@/lib/auth";

import {
  ApiError,
  badRequest,
  forbidden,
  notFound,
  tooManyRequests,
  unauthorized,
} from "@/lib/errors";

// Consistent API envelope: success -> raw payload, failure ->
// { error: { code, message, details? } } with a matching HTTP status.

export { ApiError, badRequest, forbidden, notFound, tooManyRequests, unauthorized };

export function errorResponse(error: unknown, requestId: string): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json(
      { error: { code: error.code, message: error.message, details: error.details, requestId } },
      { status: error.status },
    );
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "validation_error",
          message: "Invalid request data",
          details: error.flatten(),
          requestId,
        },
      },
      { status: 400 },
    );
  }
  logger.error("unhandled api error", {
    requestId,
    error: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
  });
  return NextResponse.json(
    { error: { code: "internal_error", message: "Something went wrong", requestId } },
    { status: 500 },
  );
}

export interface AuthenticatedContext {
  userId: string;
  requestId: string;
}

type Handler<P> = (
  req: Request,
  ctx: AuthenticatedContext & { params: P },
) => Promise<NextResponse | Response>;

/**
 * Wraps a route handler with request correlation, authentication and
 * consistent error handling. Every protected route goes through this.
 */
export function withAuth<P = Record<string, never>>(handler: Handler<P>) {
  return async (req: Request, routeCtx?: { params: P }): Promise<Response> => {
    const requestId = req.headers.get("x-request-id") ?? randomUUID();
    try {
      const session = await auth();
      const userId = session?.user?.id;
      if (!userId) throw unauthorized();
      const res = await handler(req, {
        userId,
        requestId,
        params: (routeCtx?.params ?? {}) as P,
      });
      res.headers.set("x-request-id", requestId);
      return res;
    } catch (error) {
      return errorResponse(error, requestId);
    }
  };
}

/** Same wrapper for routes that must work unauthenticated (health, shares). */
export function withRequest<P = Record<string, never>>(
  handler: (req: Request, ctx: { requestId: string; params: P }) => Promise<Response>,
) {
  return async (req: Request, routeCtx?: { params: P }): Promise<Response> => {
    const requestId = req.headers.get("x-request-id") ?? randomUUID();
    try {
      return await handler(req, { requestId, params: (routeCtx?.params ?? {}) as P });
    } catch (error) {
      return errorResponse(error, requestId);
    }
  };
}

export async function parseBody<T>(req: Request, schema: ZodSchema<T>): Promise<T> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw badRequest("Request body must be valid JSON");
  }
  return schema.parse(json);
}
