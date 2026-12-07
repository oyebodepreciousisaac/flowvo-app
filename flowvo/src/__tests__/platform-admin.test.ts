import { describe, it, expect, afterEach } from "vitest";
import bcrypt from "bcryptjs";
import {
  createPlatformAdminSessionToken,
  decodePlatformAdminPasswordHash,
  isPlatformAdminCredentialsConfigured,
  isPlatformAdminEmail,
  parsePlatformAdminEmails,
  verifyPlatformAdminCredentials,
  verifyPlatformAdminSessionToken,
} from "@/lib/platform-admin";
import { isPublicPath } from "@/lib/public-paths";
import {
  buildPlatformTrendSeries,
  buildRealBusinessBaseWhere,
  clampPage,
  isAutomatedTestEmail,
  parseAdminDateRange,
} from "@/lib/admin-telemetry";

describe("Platform Owner Admin Access & Security", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("parses comma-separated admin emails, trimming and lowercasing", () => {
    expect(
      parsePlatformAdminEmails("  Owner@Settlevo.com , cofounder@settlevo.com, invalid ")
    ).toEqual(["owner@settlevo.com", "cofounder@settlevo.com"]);
  });

  it("returns empty array when allowlist env is unset or blank", () => {
    expect(parsePlatformAdminEmails(undefined)).toEqual([]);
    expect(parsePlatformAdminEmails("")).toEqual([]);
    expect(parsePlatformAdminEmails("   ,   ")).toEqual([]);
  });

  it("fails closed when PLATFORM_ADMIN_EMAILS is unset or empty", () => {
    delete process.env.PLATFORM_ADMIN_EMAILS;
    expect(isPlatformAdminEmail("owner@settlevo.com")).toBe(false);

    process.env.PLATFORM_ADMIN_EMAILS = "";
    expect(isPlatformAdminEmail("owner@settlevo.com")).toBe(false);
  });

  it("matches configured admin emails case-insensitively and trims whitespace", () => {
    process.env.PLATFORM_ADMIN_EMAILS = "founder@settlevo.app, ops@settlevo.app";

    expect(isPlatformAdminEmail("FOUNDER@settlevo.app")).toBe(true);
    expect(isPlatformAdminEmail("  ops@settlevo.app  ")).toBe(true);
  });

  it("rejects unauthorized, null, or lookalike substring emails", () => {
    process.env.PLATFORM_ADMIN_EMAILS = "founder@settlevo.app";

    expect(isPlatformAdminEmail(null)).toBe(false);
    expect(isPlatformAdminEmail(undefined)).toBe(false);
    expect(isPlatformAdminEmail("")).toBe(false);
    expect(isPlatformAdminEmail("random@business.com")).toBe(false);
    expect(isPlatformAdminEmail("founder@settlevo.app.evil.com")).toBe(false);
    expect(isPlatformAdminEmail("not-founder@settlevo.app")).toBe(false);
  });

  it("decodes raw and base64-encoded bcrypt hashes safely", async () => {
    const rawHash = await bcrypt.hash("TestAdminPass123!", 4);
    const b64Hash = Buffer.from(rawHash, "utf8").toString("base64");

    expect(decodePlatformAdminPasswordHash(rawHash)).toBe(rawHash);
    expect(decodePlatformAdminPasswordHash(b64Hash)).toBe(rawHash);
    expect(decodePlatformAdminPasswordHash(`base64:${b64Hash}`)).toBe(rawHash);
    expect(decodePlatformAdminPasswordHash("not-a-bcrypt-hash")).toBeNull();
    expect(decodePlatformAdminPasswordHash("")).toBeNull();
  });

  it("verifies standalone admin credentials and fails closed when unconfigured", async () => {
    delete process.env.PLATFORM_ADMIN_USERNAME;
    delete process.env.PLATFORM_ADMIN_PASSWORD_HASH;
    expect(isPlatformAdminCredentialsConfigured()).toBe(false);
    expect(await verifyPlatformAdminCredentials("admin", "anything")).toBe(false);

    const hash = await bcrypt.hash("Synthetic-Pass-99!", 4);
    const b64Hash = Buffer.from(hash, "utf8").toString("base64");

    expect(
      isPlatformAdminCredentialsConfigured({ username: "admin", passwordHash: b64Hash })
    ).toBe(true);

    expect(
      await verifyPlatformAdminCredentials("admin", "Synthetic-Pass-99!", {
        username: "admin",
        passwordHash: b64Hash,
      })
    ).toBe(true);

    expect(
      await verifyPlatformAdminCredentials("wrong-user", "Synthetic-Pass-99!", {
        username: "admin",
        passwordHash: b64Hash,
      })
    ).toBe(false);

    expect(
      await verifyPlatformAdminCredentials("admin", "wrong-pass", {
        username: "admin",
        passwordHash: b64Hash,
      })
    ).toBe(false);
  });

  it("signs, verifies, and rejects tampered or expired admin session tokens", () => {
    const secret = "a".repeat(64);
    const now = 1_700_000_000_000;

    const token = createPlatformAdminSessionToken("admin", { secret, nowMs: now });
    expect(token).toBeTruthy();

    const verified = verifyPlatformAdminSessionToken(token, { secret, nowMs: now + 1000 });
    expect(verified).toEqual({ username: "admin", issuedAt: now });

    // Tamper with signature
    const tampered = `${token!.slice(0, -4)}dead`;
    expect(verifyPlatformAdminSessionToken(tampered, { secret, nowMs: now + 1000 })).toBeNull();

    // Wrong secret
    expect(
      verifyPlatformAdminSessionToken(token, { secret: "b".repeat(64), nowMs: now + 1000 })
    ).toBeNull();

    // Expired (> 8 hours)
    expect(
      verifyPlatformAdminSessionToken(token, {
        secret,
        nowMs: now + 8 * 60 * 60 * 1000 + 1000,
      })
    ).toBeNull();
  });

  it("keeps /admin protected while allowing /admin/login and /api/admin/auth/login", () => {
    expect(isPublicPath("/admin/login")).toBe(true);
    expect(isPublicPath("/api/admin/auth/login")).toBe(true);
    expect(isPublicPath("/api/admin/auth/logout")).toBe(true);
    expect(isPublicPath("/admin")).toBe(false);
  });
});

describe("Platform Admin Scale, Filtering & Analytics Telemetry", () => {
  it("filters out synthetic test email domains and orphan businesses", () => {
    expect(isAutomatedTestEmail("seed@example.com")).toBe(true);
    expect(isAutomatedTestEmail("qa@flowvo.test")).toBe(true);
    expect(isAutomatedTestEmail("bot@test.com")).toBe(true);
    expect(isAutomatedTestEmail("founder@realbusiness.ng")).toBe(false);

    const where = buildRealBusinessBaseWhere();
    expect(where.users).toEqual({ some: {} });
    expect(where.NOT.length).toBeGreaterThanOrEqual(3);
  });

  it("parses date ranges safely including swapped custom boundaries", () => {
    const now = new Date("2026-12-07T12:00:00.000Z");

    const today = parseAdminDateRange({ range: "today", now });
    expect(today.key).toBe("today");
    expect(today.bucketUnit).toBe("hour3");

    const last7 = parseAdminDateRange({ range: "7d", now });
    expect(last7.key).toBe("7d");
    expect(last7.bucketUnit).toBe("day");

    const swappedCustom = parseAdminDateRange({
      range: "custom",
      from: "2026-12-05",
      to: "2026-12-01",
      now,
    });
    expect(swappedCustom.key).toBe("custom");
    expect(swappedCustom.fromInput).toBe("2026-12-01");
    expect(swappedCustom.toInput).toBe("2026-12-05");
  });

  it("builds accurate daily trend buckets and clamps high-volume pagination", () => {
    const now = new Date("2026-12-07T12:00:00.000Z");
    const range = parseAdminDateRange({ range: "7d", now });

    const series = buildPlatformTrendSeries({
      businessDates: [new Date("2026-12-06T09:00:00.000Z"), new Date("2026-12-07T10:00:00.000Z")],
      invoiceRows: [
        {
          status: "PAID",
          total: 2500000,
          currency: "NGN",
          createdAt: new Date("2026-12-06T11:00:00.000Z"),
          paidAt: new Date("2026-12-07T08:30:00.000Z"),
        },
      ],
      dateRange: range,
      targetCurrency: "NGN",
      now,
    });

    expect(series.length).toBe(7);
    expect(series[5].signupsCount).toBe(1);
    expect(series[5].invoicesCreatedCount).toBe(1);
    expect(series[6].signupsCount).toBe(1);
    expect(series[6].paidInvoicesCount).toBe(1);
    expect(series[6].paidAmount).toBe(2500000);

    const paged = clampPage("999", 1050, 15);
    expect(paged.totalPages).toBe(70);
    expect(paged.page).toBe(70);
    expect(paged.startItem).toBe(1036);
    expect(paged.endItem).toBe(1050);
  });
});
