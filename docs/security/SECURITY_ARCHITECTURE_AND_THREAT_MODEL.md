# Settlevo — Security Architecture & Threat Model

> **Assessment Date:** December 4, 2026  
> **Framework Basis:** OWASP ASVS 5.0.0, Microsoft SDL STRIDE, OWASP API Security Top 10:2023

---

## 1. Trust Boundaries & Data-Flow Architecture

```text
+----------------------------------------------------------------------------------------+
| UNTRUSTED INTERNET ZONE                                                                |
| - Customer Browsers (/enquiry/[slug], /q/[quoteToken], /invoices/view/[id], /print)    |
| - Malicious Crawlers / Scanners / External Link Prefetchers                            |
| - External Webhook Senders (Paystack, Stripe, Resend)                                  |
+-----------+------------------------------+-------------------------------+-------------+
            | HTTPS (Vercel Edge)          | HTTPS + Signatures            | HTTPS
            v                              v                               v
+----------------------------------------------------------------------------------------+
| TRUST BOUNDARY 1: NEXT.JS EDGE PROXY & SECURITY HEADERS (`next.config.ts`, `proxy.ts`) |
| - Applies CSP, HSTS, X-Frame-Options: DENY, nosniff                                    |
| - Enforces cookie presence for workspace routes & `/admin` (redirects `/admin` -> /login)|
| - Allows `PUBLIC_PATHS` & `PUBLIC_PREFIXES` (`public-paths.ts`)                        |
+-----------+----------------------------------------------+-----------------------------+
            |                                              |
            v                                              v
+-----------------------------------+      +---------------------------------------------+
| TRUST BOUNDARY 2: AUTHENTICATED   |      | TRUST BOUNDARY 3: STANDALONE OWNER ADMIN    |
| WORKSPACE APIs (`businessId`)     |      | (`/admin`, `/admin/login`, `/api/admin/...`)|
| - `getCurrentSession()` cookie    |      | - `settlevo_admin_session` (HMAC, 8h) OR    |
| - `isSameOrigin()` CSRF check     |      |   `PLATFORM_ADMIN_EMAILS`                   |
| - Logical row scoping by tenant   |      | - Cross-tenant aggregate read-only telemetry|
+-----------+-----------------------+      +----------------------+----------------------+
            |                                                     |
            +--------------------------+--------------------------+
                                       |
                                       v
+----------------------------------------------------------------------------------------+
| TRUST BOUNDARY 4: POSTGRESQL DATA LAYER (Neon Pooled + Direct) & CRYPTO VAULT          |
| - Prisma ORM (`@prisma/client` 5.22.0) single owner/service DB role                    |
| - AES-256-GCM (`FIELD_ENCRYPTION_KEY`) for paymentDetails, paystackSecretKey, stripeSecretKey |
| - Plaintext tables: Business (incl. bankAccountNumber), User, Session, Lead, Quote,    |
|   Job, Invoice, ReviewRequest, ActivityLog (incl. base64 receiptDataUrl)               |
+--------------------------------------+-------------------------------------------------+
                                       |
                                       v (Server Outbound HTTP)
+----------------------------------------------------------------------------------------+
| TRUST BOUNDARY 5: THIRD-PARTY EXTERNAL SERVICES                                        |
| - Paystack (`api.paystack.co`), Stripe (`api.stripe.com`), Resend (`api.resend.com`)   |
| - Cloudflare Turnstile (`challenges.cloudflare.com`)                                   |
| - Arbitrary Tenant-Supplied Web Push Endpoints (`web-push.sendNotification`) [RISK]    |
+----------------------------------------------------------------------------------------+
```

---

## 2. Asset & Sensitive Data Classification Inventory

| Asset | Storage Location | Owner | Sensitivity | Protection Today | Exposure Risk |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **User Credentials (`passwordHash`)** | `User.passwordHash` (PostgreSQL) | User / Business | **Critical** | `bcryptjs` cost 12; never selected in public APIs `[VERIFIED]` | Brute-force on missing rate limit (`change-password`) |
| **Workspace Session Tokens** | `Session.sessionToken` + `settlevo_session` cookie | User | **Critical** | 256-bit random hex; `httpOnly`, `sameSite: "lax"`, `secure` in prod `[VERIFIED]` | Not all sessions revoked on `change-password` |
| **Platform Admin Credentials & Session** | Env (`PLATFORM_ADMIN_*`) + `settlevo_admin_session` cookie | Platform Owner | **Critical** | Fail-closed env vars, cost-12 bcrypt, HMAC `HttpOnly` `SameSite=Strict` 8h cookie `[VERIFIED]` | Secret rotation needed if `FIELD_ENCRYPTION_KEY` fallback used |
| **Gateway Secret Keys (`paystackSecretKey`, `stripeSecretKey`)** | `Business` table (PostgreSQL) | Business Owner | **Critical** | Encrypted via AES-256-GCM (`FIELD_ENCRYPTION_KEY`) `[VERIFIED]` | **CRITICAL LEAK:** Returned raw (encrypted) in `POST /api/quotes/[quoteToken]/accept` when `ACCEPTED` |
| **Web Push Subscriptions (`pushSubscriptions`)** | `Business.pushSubscriptions` (JSON string) | Business Owner | **High** | Scoped to business `[VERIFIED]` | Leaked in `POST /api/quotes/[quoteToken]/accept` + SSRF on unvalidated `endpoint` |
| **Bank Transfer Details (`paymentDetails`, `bankAccountNumber`, `bankCode`)** | `Business` table (PostgreSQL) | Business Owner | **Medium–High** | `paymentDetails` AES-256-GCM encrypted; `bankAccountNumber` plaintext `[VERIFIED]` | Exposed via public `/invoices/view/[id]` & `/invoices/[id]/print` by CUID alone |
| **Customer PII (`customerName`, `email`, `phone`, `address`)** | `Lead`, `Quote`, `Job`, `Invoice`, `ReviewRequest`, `ActivityLog` | Business Owner | **High** | Tenant-scoped via `businessId` in workspace `[VERIFIED]` | Exposed on CUID invoice portals, `ActivityLog.detail`, & Resend webhook cross-tenant query |
| **Receipt Proof Images (`receiptDataUrl`)** | `ActivityLog.detail` (JSON string, up to ~2.8MB) | Business / Customer | **Medium–High** | Base64 regex (`image/png|jpeg|webp`), `quoteToken` check `[VERIFIED]` | Lacks magic-byte verification; bloats `ActivityLog` |
| **Business Logos (`logoUrl`)** | `Business.logoUrl` (PostgreSQL) | Business Owner | **Low–Medium** | Max 3,000,000 chars string `[VERIFIED]` | Permits `image/svg+xml` data URI & arbitrary `https://` URLs |

---

## 3. STRIDE Threat Model & Attack Paths

| Threat Category | Threat Actor | Attack Path (Verified in Code or Architecture) | Impact | Status / Mitigation |
| :--- | :--- | :--- | :--- | :--- |
| **Spoofing (S)** | External Attacker | Calls `/api/webhooks/resend` in non-prod or without Svix verification; or spoofs `Origin: https://app.settlevo.com.evil.com` to bypass `isSameOrigin()` prefix check; or spoofs `Host` header to poison email/payment callback links. | Forged email bounces, CSRF state changes, phishing links in emails | **OPEN:** `SET-SEC-003`, `SET-SEC-007`, `SET-SEC-012` |
| **Tampering (T)** | Malicious Customer / Concurrency | Concurrent webhook + `?paid=true` return races `processInvoicePaymentSuccess`; customer calls `POST /api/quotes/[token]/decline` on an already `PAID` quote; owner updates currency on invoice without converting `discountPence`/`taxPence`/`deliveryFeePence`. | Duplicate review emails/logs, corrupted financial state, mixed-currency totals | **OPEN:** `SET-SEC-006`, `SET-SEC-008` |
| **Repudiation (R)** | Malicious Tenant / Attacker | Automated brute-force on `/api/auth/change-password` or `/api/quotes/[token]/accept` produces no structured security event alerts; `ActivityLog` mixes business feed with audit trail. | Undetected account/token guessing; weak forensic timeline | **OPEN:** `SET-SEC-014` + SOC gaps |
| **Information Disclosure (I)** | Unauthenticated Internet User | Calls `POST /api/quotes/[token]/accept` on an accepted quote to dump raw `quote.business` (encrypted gateway secrets, `pushSubscriptions`, phone/email); enumerates/accesses `/invoices/view/[cuid]` & `/invoices/[cuid]/print`; triggers `503` on `/api/health` to read raw DB error; uses login `?callbackUrl=https://evil.com`. | Secret key ciphertext + PII + bank detail disclosure; phishing | **OPEN:** `SET-SEC-001`, `SET-SEC-002`, `SET-SEC-011`, `SET-SEC-018` |
| **Denial of Service (D)** | Unauthenticated / Malicious Tenant | Sends oversized constrained payloads to Zod `4.6.5` (GHSA-mrhx-c7xc-m3w5); floods un-rate-limited `/api/banks/resolve` or `/api/quotes/[id]/receipt` (2.8MB rows written to `ActivityLog`); triggers `NaN` date crash in `/api/jobs/[id]`. | Memory exhaustion, DB storage bloat, unhandled 500 errors | **OPEN:** `SET-SEC-010`, `SET-SEC-014`, `SET-SEC-018` |
| **Elevation of Privilege / SSRF (E)** | Authenticated Malicious Tenant | Registers `https://169.254.169.254/...` or `http://127.0.0.1:...` via `POST /api/notifications/push` and triggers quote/lead event to force server-side `web-push` POST (`SSRF`); or executes HTML injection into owner inbox via `/api/enquiry/[slug]`. | Internal network/metadata probing, owner inbox phishing/XSS in HTML mail clients | **OPEN:** `SET-SEC-009`, `SET-SEC-012` |

---

## 4. Unknowns Requiring Environment Access to Confirm

- `[UNKNOWN]` Production Neon PostgreSQL database role privileges (whether runtime `DATABASE_URL` connects as table owner/superuser or a least-privilege role; Neon RLS is not currently used in Prisma queries).
- `[UNKNOWN]` Vercel runtime environment variable values (`FIELD_ENCRYPTION_KEY`, `CRON_SECRET`, `RESEND_WEBHOOK_SECRET`, `STRIPE_WEBHOOK_SECRET`, `TURNSTILE_SECRET_KEY`, `PLATFORM_ADMIN_*`).
- `[UNKNOWN]` DNS records (`SPF`, `DKIM`, `DMARC`) and custom domain TLS posture on live deployment.
