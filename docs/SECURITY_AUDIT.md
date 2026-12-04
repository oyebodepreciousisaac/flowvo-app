# Settlevo — Security Architecture & Assessment Programme

> **Application Root:** `flowvo/` (Baseline Commit: `df20005`, Assessed: December 4, 2026)  
> **Regression Verification Baseline:** Verified via `cd flowvo && npm test` (`16 files, 110 / 110 tests passing`), `npx tsc --noEmit`, `npm run lint`, `next build`, and `npm audit --omit=dev`  
> **Overall Baseline Posture:** **1 Critical (P0) | 9 High (P1) | 7 Medium (P2) | 1 Low (P3)** — Remediation sprint required (`CONDITIONAL NO-GO` for broad external launch until P0/P1 findings close)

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

## 2. Verified Controls Today vs Top Priority Remediation Queue

### Implemented & Verified Controls
- **Password Hashing & Timing Protection:** `bcrypt` cost factor 12 with constant-time dummy hash verification (`flowvo/src/lib/auth.ts`, `api/auth/login/route.ts`, `lib/platform-admin.ts`).
- **Standalone Platform Owner Console (`/admin`):** Fail-closed `PLATFORM_ADMIN_USERNAME` + `PLATFORM_ADMIN_PASSWORD_HASH` (or `PLATFORM_ADMIN_EMAILS`), signed `HttpOnly` `SameSite=Strict` 8h cookie, and 5/15m IP rate limit.
- **Tenant Workspace Isolation:** Authenticated workspace API routes enforce `businessId: session.user.businessId` server-side.
- **Encryption at Rest (Production):** AES-256-GCM via `FIELD_ENCRYPTION_KEY` for `paymentDetails`, `paystackSecretKey`, and `stripeSecretKey`; throws in `production` if missing.
- **Return-URL Verification:** `?paid=true` redirects never mark an invoice `PAID` without server-side Paystack/Stripe settlement verification (`verifyAndConfirmInvoiceReturnPayment`).
- **Base Security Headers:** `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and CSP (`flowvo/next.config.ts`).

### Correction to Prior Documentation Discrepancy
- Earlier audit notes stated receipt uploads validated binary magic bytes; direct code review confirms `flowvo/src/app/api/quotes/[id]/receipt/route.ts:19-27` currently checks only a base64 data-URI regex (`data:image/(png|jpeg|jpg|webp)`), **not** decoded file magic bytes. Tracked as **`SET-SEC-013`**.

### Priority Remediation Queue (Phase 5 — Pending Owner Approval to Begin Code Changes)
- **P0 (`SET-SEC-001`):** Remove raw `quote` (`include: { business: true }`) disclosure in `POST /api/quotes/[quoteToken]/accept` when `quote.status === "ACCEPTED"`.
- **P1 (`SET-SEC-002`..`SET-SEC-010`):** Add cryptographic `invoiceToken` capability tokens for public invoice/print routes; convert Resend webhook to fail-closed Svix signature + tenant-scoped matching; fix Paystack pre-sig DB lookup & `undefined` ref `OR`; fix Stripe `NaN` timestamp, multi-`v1` signatures, currency checks, and Checkout Session ID query; make `processInvoicePaymentSuccess` & `paid` route atomic; tighten `isSameOrigin()` to exact URL `.origin` matching; enforce strict quote/invoice state transitions & full currency conversion math; prevent Web Push blind SSRF; and upgrade vulnerable runtime dependencies (`zod >=4.6.6`, `nodemailer >=10.1.4`, `next >=16.5.0`).
