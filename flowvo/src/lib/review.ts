/**
 * Helper utilities for Google Review URL validation and review automation
 */

const ALLOWED_GOOGLE_HOSTS = new Set([
  "g.page",
  "maps.app.goo.gl",
  "goo.gl",
  "maps.google.com",
  "www.google.com",
  "google.com",
  "search.google.com",
]);

export function isValidGoogleReviewUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return false;
  }
  if (parsed.username || parsed.password) {
    return false;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_GOOGLE_HOSTS.has(host)) {
    return false;
  }

  if (host === "google.com" || host === "www.google.com") {
    return parsed.pathname.startsWith("/maps");
  }

  if (host === "search.google.com") {
    return parsed.pathname.startsWith("/local/");
  }

  return parsed.pathname.length > 1;
}
