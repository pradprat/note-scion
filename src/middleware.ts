import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionValue } from "@/lib/session";

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (await verifySessionValue(request.cookies.get(SESSION_COOKIE)?.value)) {
    return NextResponse.next();
  }

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  if (pathname !== "/") url.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(url, request.method === "GET" ? 307 : 303);
}

export const config = {
  matcher: [
    "/((?!login|session|demo|api/mcp|api/images/|oauth/register|oauth/token|oauth/revoke|\\.well-known|_next/|favicon\\.ico|icon|apple-icon|robots\\.txt|(?:mcp|sse)(?:/|$)).*)",
  ],
};
