import crypto from "crypto";
import { cookies } from "next/headers";
import { verifyPassword } from "@/lib/auth";

export const PLATFORM_ADMIN_COOKIE_NAME = "settlevo_admin_session";
const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const ADMIN_SESSION_TTL_SECONDS = 8 * 60 * 60;
const DUMMY_BCRYPT_HASH = "$2b$12$invalidhashfortimingprotection000000000000000000000000";

/**
 * Parse the comma-separated allowlist of platform owner email addresses
 * from PLATFORM_ADMIN_EMAILS. Fail-closed: an empty or missing env variable
 * grants access to nobody.
 */
export function parsePlatformAdminEmails(
  rawEnv: string | undefined | null = process.env.PLATFORM_ADMIN_EMAILS
): string[] {
  if (!rawEnv || typeof rawEnv !== "string") {
    return [];
  }

  return rawEnv
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 3 && entry.includes("@"));
}

function sha256Buffer(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

function timingSafeTextEqual(a: string, b: string): boolean {
  return crypto.timingSafeEqual(sha256Buffer(a), sha256Buffer(b));
}

/**
 * Constant-time allowlist check for the Settlevo platform owner console (/admin).
 * Never falls back to any hardcoded email in source code.
 */
export function isPlatformAdminEmail(
  email?: string | null,
  rawEnv: string | undefined | null = process.env.PLATFORM_ADMIN_EMAILS
): boolean {
  if (!email || typeof email !== "string") {
    return false;
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) {
    return false;
  }

  const allowlist = parsePlatformAdminEmails(rawEnv);
  if (allowlist.length === 0) {
    return false;
  }

  const candidateDigest = sha256Buffer(normalizedEmail);
  let matched = false;

  for (const allowedEmail of allowlist) {
    const allowedDigest = sha256Buffer(allowedEmail);
    if (crypto.timingSafeEqual(candidateDigest, allowedDigest)) {
      matched = true;
    }
  }

  return matched;
}

/**
 * Accepts either a raw bcrypt hash ($2a$/$2b$/$2y$...) or a base64-encoded bcrypt
 * hash (optional "base64:" prefix) to avoid dotenv `$` variable-expansion issues.
 */
export function decodePlatformAdminPasswordHash(
  rawHash: string | undefined | null = process.env.PLATFORM_ADMIN_PASSWORD_HASH
): string | null {
  if (!rawHash || typeof rawHash !== "string") {
    return null;
  }

  const trimmed = rawHash.trim();
  if (!trimmed) {
    return null;
  }

  if (/^\$2[aby]\$\d{2}\$/.test(trimmed)) {
    return trimmed;
  }

  const b64Candidate = trimmed.startsWith("base64:") ? trimmed.slice(7).trim() : trimmed;
  try {
    const decoded = Buffer.from(b64Candidate, "base64").toString("utf8").trim();
    if (/^\$2[aby]\$\d{2}\$/.test(decoded)) {
      return decoded;
    }
  } catch {
    return null;
  }

  return null;
}

export function isPlatformAdminCredentialsConfigured(envOverride?: {
  username?: string | null;
  passwordHash?: string | null;
}): boolean {
  const configuredUser = (
    envOverride?.username ??
    process.env.PLATFORM_ADMIN_USERNAME ??
    ""
  ).trim();
  const configuredHash = decodePlatformAdminPasswordHash(
    envOverride?.passwordHash ?? process.env.PLATFORM_ADMIN_PASSWORD_HASH
  );
  return configuredUser.length > 0 && configuredHash !== null;
}

/**
 * Timing-safe verification of standalone admin credentials against env configuration.
 * Fail-closed: returns false if PLATFORM_ADMIN_USERNAME or PLATFORM_ADMIN_PASSWORD_HASH is unset.
 */
export async function verifyPlatformAdminCredentials(
  username: string,
  password: string,
  envOverride?: {
    username?: string | null;
    passwordHash?: string | null;
  }
): Promise<boolean> {
  const configuredUser = (
    envOverride?.username ??
    process.env.PLATFORM_ADMIN_USERNAME ??
    ""
  )
    .trim()
    .toLowerCase();
  const configuredHash = decodePlatformAdminPasswordHash(
    envOverride?.passwordHash ?? process.env.PLATFORM_ADMIN_PASSWORD_HASH
  );

  const normalizedInputUser = (username || "").trim().toLowerCase();

  if (!configuredUser || !configuredHash || !normalizedInputUser || !password) {
    await verifyPassword(password || "invalid", DUMMY_BCRYPT_HASH).catch(() => false);
    return false;
  }

  const usernameMatched = timingSafeTextEqual(normalizedInputUser, configuredUser);
  const hashToCheck = usernameMatched ? configuredHash : DUMMY_BCRYPT_HASH;
  const passwordMatched = await verifyPassword(password, hashToCheck).catch(() => false);

  return usernameMatched && passwordMatched;
}

function resolveAdminSessionSecret(secretOverride?: string): Buffer | null {
  const explicit = (secretOverride ?? process.env.PLATFORM_ADMIN_SESSION_SECRET ?? "").trim();
  if (explicit.length >= 32) {
    return crypto.createHash("sha256").update(explicit, "utf8").digest();
  }

  const fallbackKey = (process.env.FIELD_ENCRYPTION_KEY ?? "").trim();
  if (fallbackKey.length >= 32) {
    return crypto
      .createHmac("sha256", fallbackKey)
      .update("settlevo-platform-admin-session-v1", "utf8")
      .digest();
  }

  return null;
}

export function createPlatformAdminSessionToken(
  username: string,
  options?: { secret?: string; nowMs?: number }
): string | null {
  const key = resolveAdminSessionSecret(options?.secret);
  if (!key) {
    return null;
  }

  const normalizedUser = username.trim().toLowerCase();
  if (!normalizedUser) {
    return null;
  }

  const issuedAt = options?.nowMs ?? Date.now();
  const nonce = crypto.randomBytes(16).toString("hex");
  const userB64 = Buffer.from(normalizedUser, "utf8").toString("base64url");
  const payload = `${issuedAt}.${nonce}.${userB64}`;
  const signature = crypto.createHmac("sha256", key).update(payload, "utf8").digest("hex");

  return `${payload}.${signature}`;
}

export function verifyPlatformAdminSessionToken(
  token: string | undefined | null,
  options?: { secret?: string; nowMs?: number }
): { username: string; issuedAt: number } | null {
  if (!token || typeof token !== "string") {
    return null;
  }

  const key = resolveAdminSessionSecret(options?.secret);
  if (!key) {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 4) {
    return null;
  }

  const [issuedAtRaw, nonce, userB64, signatureHex] = parts;
  if (!issuedAtRaw || !nonce || !userB64 || !signatureHex) {
    return null;
  }

  const issuedAt = Number(issuedAtRaw);
  const nowMs = options?.nowMs ?? Date.now();
  if (
    !Number.isFinite(issuedAt) ||
    issuedAt <= 0 ||
    issuedAt > nowMs + 60_000 ||
    nowMs - issuedAt > ADMIN_SESSION_TTL_MS
  ) {
    return null;
  }

  const payload = `${issuedAtRaw}.${nonce}.${userB64}`;
  const expectedSig = crypto.createHmac("sha256", key).update(payload, "utf8").digest("hex");

  let sigMatches = false;
  try {
    const providedBuf = Buffer.from(signatureHex, "hex");
    const expectedBuf = Buffer.from(expectedSig, "hex");
    if (providedBuf.length === expectedBuf.length && providedBuf.length > 0) {
      sigMatches = crypto.timingSafeEqual(providedBuf, expectedBuf);
    }
  } catch {
    return null;
  }

  if (!sigMatches) {
    return null;
  }

  try {
    const username = Buffer.from(userB64, "base64url").toString("utf8").trim();
    if (!username) {
      return null;
    }
    return { username, issuedAt };
  } catch {
    return null;
  }
}

export async function createPlatformAdminSession(username: string): Promise<boolean> {
  const token = createPlatformAdminSessionToken(username);
  if (!token) {
    return false;
  }

  const cookieStore = await cookies();
  cookieStore.set(PLATFORM_ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: ADMIN_SESSION_TTL_SECONDS,
  });

  return true;
}

export async function getPlatformAdminSession(): Promise<{
  username: string;
  issuedAt: number;
} | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(PLATFORM_ADMIN_COOKIE_NAME)?.value;
  return verifyPlatformAdminSessionToken(token);
}

export async function destroyPlatformAdminSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(PLATFORM_ADMIN_COOKIE_NAME);
}
