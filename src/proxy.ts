import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/security/auth-constants";

export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  if (request.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const login = new URL("/login", request.url);
  login.searchParams.set("returnTo", request.nextUrl.pathname);
  return NextResponse.redirect(login);
}

export const config = { matcher: ["/((?!login|signup|invite|forgot-password|reset-password|api/auth|api/invitations|api/health|api/ready|api/jobs|_next/static|_next/image|favicon.ico).*)"] };
