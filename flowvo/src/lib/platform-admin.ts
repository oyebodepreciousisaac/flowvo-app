import crypto from "crypto";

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
