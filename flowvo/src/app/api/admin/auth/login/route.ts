import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createPlatformAdminSession,
  isPlatformAdminCredentialsConfigured,
  verifyPlatformAdminCredentials,
} from "@/lib/platform-admin";
import { getClientIp, isSameOrigin, rateLimit } from "@/lib/security";

const adminLoginSchema = z.object({
  username: z.string().trim().min(1, "Username is required").max(80),
  password: z.string().min(1, "Password is required").max(200),
});

// Strict brute-force limit: max 5 attempts per IP per 15 minutes
const ADMIN_LOGIN_LIMIT = 5;
const ADMIN_LOGIN_WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const ip = getClientIp(request);
  const { allowed, retryAfterMs } = rateLimit(
    `admin-login:${ip}`,
    ADMIN_LOGIN_LIMIT,
    ADMIN_LOGIN_WINDOW_MS
  );

  if (!allowed) {
    const retrySecs = Math.ceil(retryAfterMs / 1000);
    return NextResponse.json(
      {
        error: `Too many admin login attempts. Please wait ${Math.ceil(retrySecs / 60)} minute(s) before trying again.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(retrySecs) },
      }
    );
  }

  if (!isPlatformAdminCredentialsConfigured()) {
    return NextResponse.json(
      {
        error:
          "Platform admin credentials are not configured on this server (missing PLATFORM_ADMIN_USERNAME or PLATFORM_ADMIN_PASSWORD_HASH).",
      },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const parsed = adminLoginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter both your admin username and password." },
        { status: 400 }
      );
    }

    const { username, password } = parsed.data;
    const isValid = await verifyPlatformAdminCredentials(username, password);

    if (!isValid) {
      console.warn(`[admin-login] Failed login attempt from ip=${ip}`);
      return NextResponse.json(
        { error: "Incorrect admin username or password." },
        { status: 401 }
      );
    }

    const created = await createPlatformAdminSession(username);
    if (!created) {
      return NextResponse.json(
        {
          error:
            "Admin session signing key is unavailable (configure PLATFORM_ADMIN_SESSION_SECRET or FIELD_ENCRYPTION_KEY).",
        },
        { status: 503 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[admin-login]", err);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
