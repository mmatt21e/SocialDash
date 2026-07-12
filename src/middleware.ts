import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Lightweight session-cookie gate for app pages. Real authorization happens
// server-side in every API route and server component — this only prevents
// obviously-unauthenticated navigation and adds the request id header.
const PUBLIC_PATHS = [
  "/sign-in",
  "/sign-up",
  "/share",
  "/api/auth",
  "/api/health",
  "/api/share",
  "/api/demo/login",
];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const isPublic =
    PUBLIC_PATHS.some((p) => pathname.startsWith(p)) ||
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico";

  const hasSessionCookie =
    req.cookies.has("authjs.session-token") ||
    req.cookies.has("__Secure-authjs.session-token");

  if (!isPublic && !hasSessionCookie) {
    const signIn = new URL("/sign-in", req.url);
    if (pathname !== "/") signIn.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(signIn);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico)).*)"],
};
