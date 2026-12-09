/**
 * Public route matching shared by Next.js request proxy (`src/proxy.ts`) and tests.
 * Includes PWA assets so external Android WebAPK minting servers and unauthenticated
 * visitors can always fetch manifest, service worker, and icons with HTTP 200.
 */

export const PUBLIC_PATHS = [
  "/",
  "/login",
  "/admin/login",
  "/register",
  "/forgot-password",
  "/privacy",
  "/terms",
  "/manifest.json",
  "/sw.js",
  "/offline.html",
  "/settlevo-icon.svg",
  "/settlevo-logo.svg",
  "/favicon.ico",
];

export const PUBLIC_PREFIXES = [
  "/reset-password/",
  "/enquiry/",
  "/q/",
  "/invoices/view/",
  "/unsubscribe/",
  "/api/enquiry/",
  "/api/auth/",
  "/api/admin/auth/",
  "/api/cron/",
  "/api/webhooks/",
  "/api/health",
  "/icons/",
  "/_next/",
  "/favicon",
];

export function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.includes(pathname)) return true;
  if (PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return true;
  // Public customer quote actions (protected by high-entropy quoteToken in route handler)
  if (
    pathname.startsWith("/api/quotes/") &&
    (pathname.endsWith("/accept") || pathname.endsWith("/decline") || pathname.endsWith("/receipt"))
  ) {
    return true;
  }
  // Public customer invoice print/PDF view
  if (pathname.startsWith("/invoices/") && pathname.endsWith("/print")) {
    return true;
  }
  return false;
}

