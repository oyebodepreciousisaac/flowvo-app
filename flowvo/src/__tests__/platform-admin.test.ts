import { describe, it, expect, afterEach } from "vitest";
import {
  isPlatformAdminEmail,
  parsePlatformAdminEmails,
} from "@/lib/platform-admin";

describe("Platform Owner Admin Allowlist", () => {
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
});
