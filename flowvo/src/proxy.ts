import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isPublicPath } from "@/lib/public-paths";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  const adminSessionToken = request.cookies.get("settlevo_admin_session")?.value;

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const tenantToken =
      request.cookies.get("settlevo_session")?.value ??
      request.cookies.get("flowvo_session")?.value;

    if (!adminSessionToken && !tenantToken) {
      return NextResponse.redirect(new URL("/admin/login", request.url));
    }

    return NextResponse.next();
  }

  const sessionToken =
    request.cookies.get("settlevo_session")?.value ??
    request.cookies.get("flowvo_session")?.value;

  if (!sessionToken) {
    // API routes must return JSON 401, never HTML redirect
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for static files and PWA assets:
     * - _next/static, _next/image
     * - favicon.ico, manifest.json, sw.js, offline.html
     * - icons/, *.svg, *.png
     */
    "/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|offline.html|icons/|.*\\.svg$|.*\\.png$).*)",
  ],
};
