# Settlevo — Security Architecture & Assessment Programme

> **Application Root:** `flowvo/` (Phase 5 Hardened & Verified: December 4, 2026)  
> **Regression Verification:** Verified via `cd flowvo && npm test` (`17 files, 125 / 125 tests passing`), `npx tsc --noEmit`, `npm run lint` (`0` errors), `next build` (`16.5.0`), and `npm audit --omit=dev` (`found 0 vulnerabilities`)  
> **Overall Posture:** **16 CLOSED / VERIFIED | 2 MITIGATED (V1 Complete; V2 Distributed Redis / Key-Rotation Runbook Optional) | 0 OPEN P0/P1** — Ready for staging/production deployment pending live Vercel env var & post-deploy header check

---

## 1. Canonical Security Programme Index (`docs/security/`)

This file serves as Settlevo's top-level security overview. Complete baseline evidence, attack paths, OWASP ASVS **5.0.0** control mappings, SOC detections, playbooks, and privacy maps live under `docs/security/`:

1. [Security Scope & Rules of Engagement](./security/SECURITY_SCOPE_AND_RULES_OF_ENGAGEMENT.md)
2. [Security Architecture & Threat Model (STRIDE)](./security/SECURITY_ARCHITECTURE_AND_THREAT_MODEL.md)
3. [OWASP ASVS 5.0.0, API Top 10 & WSTG 4.2 Control Matrix](./security/ASVS_CONTROL_MATRIX.md)
4. [Comprehensive Baseline Security Assessment Report](./security/SECURITY_ASSESSMENT_REPORT.md)
5. [Master Vulnerability Register & Prioritized Roadmap](./security/VULNERABILITY_REGISTER.md)
6. [Penetration Test Plan & Baseline Results](./security/PENETRATION_TEST_PLAN_AND_RESULTS.md)
7. [SOC Logging, Detection & Alerting Specification](./security/SOC_LOGGING_DETECTION_AND_ALERTING.md)
8. [Incident Response & Recovery Playbooks (NIST SP 800-61r3)](./security/INCIDENT_RESPONSE_AND_RECOVERY_PLAYBOOKS.md)
9. [Secure Release Checklist & DevSecOps Gates](./security/SECURE_RELEASE_CHECKLIST.md)
10. [Security Exceptions & Risk Acceptance Log](./security/SECURITY_EXCEPTIONS_AND_RISK_ACCEPTANCE.md)
11. [SBOM & Dependency Security](./security/SBOM_AND_DEPENDENCY_SECURITY.md)
12. [Privacy & Data Retention Map (NDPA 2023 / GAID)](./security/PRIVACY_AND_DATA_RETENTION_MAP.md)

*(Governing assessment protocol: [`SETTLEVO_FULL_SECURITY_ASSESSMENT_PROMPT.md`](./SETTLEVO_FULL_SECURITY_ASSESSMENT_PROMPT.md) and persistent workspace safeguards in [`AGENTS.md`](../AGENTS.md).)*

---

## 2. Verified Security Controls (Post-Phase 5)

### Implemented & Verified Controls
- **Password Hashing & Timing Protection:** `bcrypt` cost factor 12 with constant-time dummy hash verification (`flowvo/src/lib/auth.ts`, `api/auth/login/route.ts`, `lib/platform-admin.ts`), plus atomic session revocation on password change (`api/auth/change-password`).
- **Standalone Platform Owner Console (`/admin`):** Fail-closed `PLATFORM_ADMIN_USERNAME` + `PLATFORM_ADMIN_PASSWORD_HASH` (or `PLATFORM_ADMIN_EMAILS`), signed `HttpOnly` `SameSite=Strict` 8h cookie, and 5/15m IP rate limit.
- **Tenant Workspace & Public Capability Isolation:** Authenticated workspace API routes enforce `businessId: session.user.businessId`; customer-facing `/invoices/view/[id]` & `/invoices/[id]/print` enforce 256-bit `invoiceToken` capability URLs (`SET-SEC-002`); `POST /api/quotes/[id]/accept` strips `business` & `lead` secrets (`SET-SEC-001`).
- **Webhook & Payment Integrity:** Fail-closed Svix HMAC-SHA256 verification + tenant isolation on Resend (`SET-SEC-003`), signature-first non-wildcard Paystack verification (`SET-SEC-004`), strict Stripe numeric timestamp / multi-`v1` / currency / Session lookup checks (`SET-SEC-005`), atomic `PAID` lock (`SET-SEC-006`), and `?paid=true` server-side gateway verification.
- **SSRF, XSS, Uploads & CSRF:** Exact URL `.origin` equality in `isSameOrigin()` (`SET-SEC-007`), PNG/JPEG/WebP magic-byte verification (`SET-SEC-013`), Web Push browser-host SSRF allowlist (`SET-SEC-009`), HTML/href/header sanitization (`SET-SEC-012`), Turnstile fail-closed catch (`SET-SEC-016`), and `next@16.5.0` / `zod@4.6.7` / `nodemailer@10.6.3` (`found 0 vulnerabilities` in `npm audit --omit=dev`).
- **Security Headers & Cache Control:** `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, CSP (`connect-src` with Turnstile), and `Cache-Control: no-store, private` on `/api/(.*)` and private routes (`flowvo/next.config.ts`).

### Remaining V2 Operational / Architectural Backlog
- **Distributed Rate Limiting:** Replace bounded in-memory sliding-window store (`MAX_RATE_LIMIT_KEYS = 2000`) with Redis/Upstash if scaling horizontally across concurrent Vercel instances (`SET-SEC-014`).
- **Nonce-Based CSP & Encryption Key Rotation:** Plan nonce-based script CSP (`SET-SEC-015`) and key-versioned rotation CLI workflow (`SET-SEC-017`).
