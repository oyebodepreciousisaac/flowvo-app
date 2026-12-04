/**
 * Security utilities:
 * - Bounded in-memory sliding-window rate limiter
 * - Strict exact-origin CSRF validation & canonical origin resolution
 * - AES-256-GCM field-level encryption (v1 versioned + legacy compatible)
 * - HTML escaping, safe URL/redirect validation, and image magic-byte verification
 * - Constant-time secret comparisons
 */

import crypto from "crypto";

// ─── 1. Bounded In-Memory Rate Limiter ────────────────────────────────────────

type WindowEntry = { timestamps: number[] };
const _store = new Map<string, WindowEntry>();
const MAX_RATE_LIMIT_KEYS = 2000;

function pruneRateLimitStore(now: number, maxWindowMs: number): void {
  if (_store.size <= MAX_RATE_LIMIT_KEYS) return;
  for (const [key, entry] of _store.entries()) {
    const active = entry.timestamps.filter((ts) => now - ts < maxWindowMs);
    if (active.length === 0) {
      _store.delete(key);
    } else {
      entry.timestamps = active;
    }
    if (_store.size <= MAX_RATE_LIMIT_KEYS) break;
  }
}

/**
 * Check whether a key (e.g., "login:1.2.3.4") has exceeded its limit.
 */
export function rateLimit(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; retryAfterMs: number } {
  const now = Date.now();
  pruneRateLimitStore(now, windowMs);

  const entry = _store.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((ts) => now - ts < windowMs);

  if (entry.timestamps.length >= limit) {
    const oldest = entry.timestamps[0];
    const retryAfterMs = Math.max(1000, windowMs - (now - oldest));
    _store.set(key, entry);
    return { allowed: false, retryAfterMs };
  }

  entry.timestamps.push(now);
  _store.set(key, entry);
  return { allowed: true, retryAfterMs: 0 };
}

/**
 * Extract the real client IP, preferring trusted edge headers over spoofable leftmost XFF.
 */
export function getClientIp(request: Request): string {
  const vercelIp = request.headers.get("x-vercel-forwarded-for");
  if (vercelIp) return vercelIp.split(",")[0].trim();

  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim();

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts[0];
  }
  return "unknown";
}

// ─── 2. Strict CSRF Origin Validation & Canonical App Origin ──────────────────

function parseExactOrigin(rawUrl: string | undefined | null): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (parsed.origin === "null") return null;
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Resolve canonical origin from trusted server configuration first (ignoring untrusted Host headers when configured).
 */
export function getCanonicalOrigin(fallbackOrigin?: string): string {
  const fromNextAuth = parseExactOrigin(process.env.NEXTAUTH_URL);
  if (fromNextAuth) return fromNextAuth;

  const fromPublicApp = parseExactOrigin(process.env.NEXT_PUBLIC_APP_URL);
  if (fromPublicApp) return fromPublicApp;

  const vercelHost = process.env.VERCEL_URL?.trim();
  if (vercelHost) {
    const normalized = vercelHost.startsWith("http") ? vercelHost : `https://${vercelHost}`;
    const fromVercel = parseExactOrigin(normalized);
    if (fromVercel) return fromVercel;
  }

  const fromFallback = parseExactOrigin(fallbackOrigin);
  if (fromFallback) return fromFallback;

  return "http://localhost:3000";
}

/**
 * Returns true when request Origin/Referer matches an exact allowed origin (protocol + host + port).
 * Never uses substring `.startsWith()` matching.
 */
export function isSameOrigin(request: Request): boolean {
  const originHeader = request.headers.get("origin")?.trim() ?? "";
  const refererHeader = request.headers.get("referer")?.trim() ?? "";
  const check = originHeader || refererHeader;

  if (!check) {
    // Allow internal/CLI calls without Origin in non-production only (tests/local dev)
    return process.env.NODE_ENV !== "production";
  }

  const checkOrigin = parseExactOrigin(check);
  if (!checkOrigin) return false;

  const allowedOrigins = new Set<string>(["http://localhost:3000", "https://localhost:3000"]);

  const nextAuthOrigin = parseExactOrigin(process.env.NEXTAUTH_URL);
  if (nextAuthOrigin) allowedOrigins.add(nextAuthOrigin);

  const publicAppOrigin = parseExactOrigin(process.env.NEXT_PUBLIC_APP_URL);
  if (publicAppOrigin) allowedOrigins.add(publicAppOrigin);

  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    const parsedVercel = parseExactOrigin(
      vercelUrl.startsWith("http") ? vercelUrl : `https://${vercelUrl}`
    );
    if (parsedVercel) allowedOrigins.add(parsedVercel);
  }

  const host = (request.headers.get("x-forwarded-host") || request.headers.get("host") || "").trim().toLowerCase();
  if (host && !/[\s/@\\]/.test(host)) {
    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0].trim().toLowerCase();
    const requestProto = parseExactOrigin(request.url)?.startsWith("https:") ? "https" : "http";
    const proto = forwardedProto === "http" || forwardedProto === "https"
      ? forwardedProto
      : process.env.NODE_ENV === "production"
      ? "https"
      : requestProto;
    const hostOrigin = parseExactOrigin(`${proto}://${host}`);
    if (hostOrigin) allowedOrigins.add(hostOrigin);
  }

  return allowedOrigins.has(checkOrigin);
}

// ─── 3. AES-256-GCM Field-Level Encryption ────────────────────────────────────

const DEV_FALLBACK_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

function getEncryptionKey(): Buffer {
  if (process.env.NODE_ENV === "production" && !process.env.FIELD_ENCRYPTION_KEY) {
    throw new Error(
      "FATAL SECURITY CONFIGURATION: FIELD_ENCRYPTION_KEY must be set in production environment. " +
        "Generate with: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\""
    );
  }
  const keyHex =
    process.env.FIELD_ENCRYPTION_KEY ||
    (process.env.NODE_ENV !== "production" ? DEV_FALLBACK_KEY : "");
  if (!keyHex || !/^[0-9a-f]{64}$/i.test(keyHex)) {
    throw new Error(
      "FIELD_ENCRYPTION_KEY env var must be a 64-character hex string (32 bytes). " +
        "Generate with: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\""
    );
  }
  return Buffer.from(keyHex, "hex");
}

function parseEncryptedParts(value: string): {
  ivHex: string;
  authTagHex: string;
  dataHex: string;
} | null {
  const parts = value.split(":");
  let ivHex: string | undefined;
  let authTagHex: string | undefined;
  let dataHex: string | undefined;

  if (parts.length === 4 && parts[0] === "v1") {
    [, ivHex, authTagHex, dataHex] = parts;
  } else if (parts.length === 3) {
    [ivHex, authTagHex, dataHex] = parts;
  } else {
    return null;
  }

  if (
    !ivHex ||
    !authTagHex ||
    !dataHex ||
    ivHex.length !== 24 ||
    authTagHex.length !== 32 ||
    dataHex.length < 2 ||
    dataHex.length % 2 !== 0 ||
    !/^[0-9a-f]+$/i.test(ivHex) ||
    !/^[0-9a-f]+$/i.test(authTagHex) ||
    !/^[0-9a-f]+$/i.test(dataHex)
  ) {
    return null;
  }

  return { ivHex, authTagHex, dataHex };
}

/**
 * Encrypt a plaintext string.
 * Returns "iv:authTag:ciphertext" (96-bit IV, 128-bit tag, AES-256-GCM).
 */
export function encryptField(plaintext: string | null | undefined): string | null {
  if (plaintext == null) return null;
  if (isEncrypted(plaintext)) return plaintext;
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Decrypt a string encrypted by encryptField().
 * If not encrypted format (legacy plaintext), returns as-is.
 * Returns null if decryption fails (tampered ciphertext or wrong key).
 */
export function decryptField(ciphertext: string | null | undefined): string | null {
  if (ciphertext == null) return null;
  const parsed = parseEncryptedParts(ciphertext);
  if (!parsed) return ciphertext;

  try {
    const key = getEncryptionKey();
    const iv = Buffer.from(parsed.ivHex, "hex");
    const authTag = Buffer.from(parsed.authTagHex, "hex");
    const data = Buffer.from(parsed.dataHex, "hex");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);
    return decipher.update(data).toString("utf8") + decipher.final("utf8");
  } catch {
    return null;
  }
}

export function isEncrypted(value: string | null | undefined): boolean {
  if (!value) return false;
  return parseEncryptedParts(value) !== null;
}

// ─── 4. HTML Sanitisation, Safe Redirects & Email Headers ─────────────────────

const HTML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#x27;",
};

export function escapeHtml(str: string | null | undefined): string {
  if (!str) return "";
  return str.replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP[char] ?? char);
}

/**
 * Escapes http(s) URLs for safe inclusion inside HTML href attributes (blocks javascript:/data:).
 */
export function escapeSafeHref(url: string | null | undefined): string {
  if (!url || typeof url !== "string") return "#";
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return "#";
  return escapeHtml(trimmed);
}

export function sanitizeEmailHeaderDisplayName(name: string | null | undefined): string {
  if (!name) return "Settlevo";
  const cleaned = name.replace(/["\r\n<>]/g, "").trim();
  return cleaned || "Settlevo";
}

/**
 * Prevents open redirects by allowing only relative internal paths starting with a single `/`.
 */
export function sanitizeInternalRedirectPath(
  raw: string | null | undefined,
  fallback: string = "/dashboard"
): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.includes("\r") ||
    trimmed.includes("\n")
  ) {
    return fallback;
  }
  return trimmed;
}

// ─── 5. Upload Magic-Byte, Logo URL & Push Endpoint SSRF Protection ───────────

/**
 * Decodes a base64 raster data URL (PNG, JPEG, WebP) and verifies actual file magic bytes.
 * Rejects SVG, HTML, spoofed headers, and oversized payloads.
 */
export function verifyRasterImageDataUrl(
  dataUrl: string,
  maxBytes: number = 2 * 1024 * 1024
): { valid: boolean; mimeType?: string; byteLength?: number } {
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    return { valid: false };
  }

  const declaredMime = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
  const base64Body = match[2];

  let buf: Buffer;
  try {
    buf = Buffer.from(base64Body, "base64");
  } catch {
    return { valid: false };
  }

  if (buf.length < 12 || buf.length > maxBytes) {
    return { valid: false };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  const isPng =
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a;

  // JPEG: FF D8 FF
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;

  // WebP: RIFF....WEBP
  const isWebp =
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP";

  if (declaredMime === "image/png" && isPng) {
    return { valid: true, mimeType: "image/png", byteLength: buf.length };
  }
  if (declaredMime === "image/jpeg" && isJpeg) {
    return { valid: true, mimeType: "image/jpeg", byteLength: buf.length };
  }
  if (declaredMime === "image/webp" && isWebp) {
    return { valid: true, mimeType: "image/webp", byteLength: buf.length };
  }

  return { valid: false };
}

function isBlockedInternalHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return true;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "0.0.0.0" ||
    host === "::" ||
    host === "::1"
  ) {
    return true;
  }

  // Block IPv4 private, loopback, link-local (AWS/cloud metadata 169.254.x.x), CGNAT, or raw IP literals
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [, aStr, bStr] = ipv4Match;
    const a = Number(aStr);
    const b = Number(bStr);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    ) {
      return true;
    }
    return true; // Reject direct IPv4 literals in general for public URLs/push
  }

  // Block IPv6 literals (e.g. ::ffff:127.0.0.1, fc00::/7, fe80::/10)
  if (host.includes(":")) {
    return true;
  }

  return false;
}

const ALLOWED_PUSH_HOST_EXACT = new Set([
  "fcm.googleapis.com",
  "android.googleapis.com",
  "updates.push.services.mozilla.com",
  "push.services.mozilla.com",
  "web.push.apple.com",
]);

const ALLOWED_PUSH_HOST_SUFFIXES = [
  ".push.apple.com",
  ".notify.windows.com",
  ".push.samsungosp.com",
  ".push.services.mozilla.com",
];

/**
 * Validates Web Push endpoint URLs against SSRF: enforces HTTPS, blocks IPs/localhost,
 * and allows only official browser Web Push endpoints.
 */
export function isSafePushEndpointUrl(endpoint: string): boolean {
  if (!endpoint || typeof endpoint !== "string") return false;
  let parsed: URL;
  try {
    parsed = new URL(endpoint.trim());
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port && parsed.port !== "443") return false;

  const hostname = parsed.hostname.toLowerCase();
  if (isBlockedInternalHost(hostname)) return false;

  if (ALLOWED_PUSH_HOST_EXACT.has(hostname)) return true;
  return ALLOWED_PUSH_HOST_SUFFIXES.some((suffix) => hostname.endsWith(suffix));
}

/**
 * Validates business logoUrl: allows verified raster base64 data URIs (PNG/JPEG/WebP, no SVG!)
 * or safe public HTTPS image URLs.
 */
export function isSafeLogoUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") return true;
  const trimmed = url.trim();
  if (!trimmed) return true;

  if (trimmed.startsWith("data:")) {
    return verifyRasterImageDataUrl(trimmed, 2_200_000).valid;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    if (isBlockedInternalHost(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

// ─── 6. Timing-Safe Comparison ────────────────────────────────────────────────

export function timingSafeCompare(
  a: string | null | undefined,
  b: string | null | undefined
): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}
