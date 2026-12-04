# Settlevo (Flowvo) — Security Architecture & OWASP Review

> **Application Root:** `flowvo/`  
> **Regression Verification:** Verified via `security-remediation.test.ts` (15 tests), `slice-d-security.test.ts` (9 tests), `platform-admin.test.ts` (5 tests), and full suite (`14 files, 95 tests passing`)

---

## 1. Security Controls Implemented

| Domain | Mechanism | Code Location |
| :--- | :--- | :--- |
| **Password Hashing** | `bcrypt` cost factor 12 + dummy hash mitigation on missing emails | `flowvo/src/lib/auth.ts`, `flowvo/src/app/api/auth/login/route.ts` |
| **Sessions** | 256-bit cryptographic tokens; `httpOnly`, `sameSite: "lax"`, `secure` in production | `flowvo/src/lib/auth.ts` |
| **Multi-Tenant Isolation** | Server-side `businessId: session.user.businessId` scoping on every authenticated query & mutation | All authenticated API routes under `flowvo/src/app/api/` |
| **Platform Owner Console** | Fail-closed `PLATFORM_ADMIN_EMAILS` constant-time SHA-256 check guarding `/admin`; excludes all secret keys and credentials from queries | `flowvo/src/lib/platform-admin.ts`, `flowvo/src/app/(app)/admin/page.tsx` |
| **Encryption at Rest** | AES-256-GCM encryption for `paymentDetails` and gateway secret keys; throws in production if `FIELD_ENCRYPTION_KEY` is missing | `flowvo/src/lib/security.ts` |
| **CSRF / Same-Origin** | `isSameOrigin(request)` validation on authenticated mutations | `flowvo/src/lib/security.ts` |
| **Webhook Verification** | Fail-closed HMAC-SHA512 (`x-paystack-signature`) for Paystack, Stripe signature validation, and Resend secret check | `flowvo/src/app/api/webhooks/*` |
| **Payment Return Verification** | `?paid=true` redirects never mark an invoice `PAID` without server-side gateway verification (`verifyAndConfirmInvoiceReturnPayment`) | `flowvo/src/lib/invoice-payment.ts` |
| **Public Token Isolation** | Public quote portals and receipt uploads require high-entropy `quoteToken`; unauthenticated internal IDs rejected | `flowvo/src/app/api/quotes/[id]/receipt/route.ts` |
| **Upload & Input Validation** | Zod schemas across API routes; receipt uploads validate image magic bytes, MIME allowlist, and size limits | `flowvo/src/app/api/**` |
| **Cron Protection** | `Authorization: Bearer <CRON_SECRET>` timing-safe check | `flowvo/src/app/api/cron/*` |
| **Anti-Bot / Rate Limiting** | Honeypot `website` field, optional Cloudflare Turnstile verification, and in-memory rate limiting | `flowvo/src/app/api/enquiry/[businessSlug]/route.ts`, `flowvo/src/lib/rate-limit.ts` |
| **Security Headers & Proxy** | Security response headers (CSP, `X-Frame-Options`, `X-Content-Type-Options`, etc.) while keeping PWA manifest/icons/SW publicly readable | `flowvo/src/proxy.ts`, `flowvo/src/lib/public-paths.ts`, `flowvo/next.config.ts` |

---

## 2. Remediated Findings Summary

1. **Payment Return `?paid=true` Bypass:** Remediated by requiring server-verified gateway settlement via `verifyAndConfirmInvoiceReturnPayment` before marking any invoice `PAID`.
2. **Webhook Signature Verification Bypass:** Enforced fail-closed signature verification when signature headers or secrets are missing.
3. **Production Encryption Key Fallback:** Enforced explicit `FIELD_ENCRYPTION_KEY` presence in production instead of falling back silently.
4. **Public Quote Receipt Upload IDOR & Validation:** Restricted unauthenticated uploads strictly to valid `quoteToken` matches and enforced file MIME/magic-byte & size checks.
5. **Android WebAPK Installability Block:** Allowed `/manifest.json`, `/sw.js`, `/offline.html`, `/icons/*`, and `/` in `src/lib/public-paths.ts` so auth redirects do not block PWA metadata fetches.

---

## 3. Known V1 Boundaries (Deferred to V2)

- Rate limiting currently uses in-memory storage per serverless instance (`src/lib/rate-limit.ts`); distributed Redis rate limiting is planned for V2.
- Security headers use static CSP rules rather than per-request CSP nonces.
