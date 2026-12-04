# Settlevo — Comprehensive Baseline Security Assessment Report

> **Assessment Date:** December 4, 2026 (Phase 5 Remediation & Release Gate Complete)  
> **Application Root:** `flowvo/` (`settlevo@0.1.0`)  
> **Status:** **GO for Staging / Beta Production Deploy** (pending live Vercel env var & DNS/TLS post-deploy check; all P0 & P1 code/dependency findings resolved and verified)

---

## 1. Executive Security Summary

Following the Phase 0–4 baseline audit (`1` Critical P0, `9` High P1, `7` Medium P2, `1` Low P3), Phase 5 executed full code, schema, dependency, and performance hardening across `flowvo/`:
- **All P0 & P1 Findings Resolved (`SET-SEC-001`..`SET-SEC-010`):** Stripped raw `Business`/`Lead` objects from public quote acceptance JSON (`SET-SEC-001`), added 256-bit `invoiceToken` capability URLs with 161 existing DB invoices backfilled (`SET-SEC-002`), converted Resend webhooks to fail-closed Svix HMAC-SHA256 verification with strict tenant scoping (`SET-SEC-003`), hardened Paystack and Stripe webhook signature/currency/session verification (`SET-SEC-004..005`), made `processInvoicePaymentSuccess` atomically idempotent (`SET-SEC-006`), enforced exact `.origin` CSRF matching (`SET-SEC-007`), locked terminal quote/invoice state transitions and currency math (`SET-SEC-008`), enforced browser push endpoint SSRF allowlists (`SET-SEC-009`), and upgraded `next@16.5.0`, `zod@4.6.7`, and `nodemailer@10.6.3` (`found 0 vulnerabilities` in `npm audit --omit=dev`, `SET-SEC-010`).
- **Defense-in-Depth & Speed (`SET-SEC-011`..`SET-SEC-018`):** Added login open-redirect protection, HTML/href/header escaping across all emails, PNG/JPEG/WebP magic-byte upload validation + SVG logo blocking, full session revocation on password change, private `Cache-Control: no-store` headers, Turnstile fail-closed behavior, atomic cron claims with failure rollback, outbound `AbortSignal.timeout(10_000)` timeouts, and split multi-MB `receipt_proof` payloads away from fast `live/status`, `notifications`, and `/admin` polling queries.

---

## 2. Standards & Versions Checked (Verified December 4, 2026)

| Standard / Policy | Verified Version / Status | Publication / Status Note | Applicability to Settlevo |
| :--- | :--- | :--- | :--- |
| **OWASP ASVS** | **5.0.0** (Latest Stable, May 2025) | `asvs.owasp.org` | Primary technical control catalogue (Level 2 target + payment/admin elevation) |
| **OWASP Top 10** | **2025** (Latest Stable, late 2025 / Jan 2026) | `top10.owasp.org` (adds A03 Software Supply Chain, A10 Exceptional Conditions) | Core web risk taxonomy |
| **OWASP API Security Top 10** | **2023** (Latest Stable) | `owasp.org/www-project-api-security/` | API BOLA, Excessive Data Exposure, Function Auth, SSRF |
| **OWASP WSTG** | **4.2** (Latest Stable; 5.0 in development) | `wstg.owasp.org` | Verification & safe test methodology |
| **NIST SSDF** | **SP 800-218 v1.1** (Final; Rev 1 / v1.2 Draft Dec 2025) | `csrc.nist.gov/Projects/ssdf` | SDLC, build, dependency, vulnerability response controls |
| **NIST CSF** | **2.0** (Final, Feb 2024) | `nist.gov/cyberframework` | Govern, Identify, Protect, Detect, Respond, Recover alignment |
| **NIST SP 800-61** | **Rev. 3** (Final, Apr 2025; supersedes Rev. 2) | `csrc.nist.gov/pubs/sp/800/61/r3/final` | CSF 2.0-aligned incident response planning |
| **PCI DSS** | **v4.0.1** | `pcisecuritystandards.org` | Card data kept out-of-scope by hosted Paystack/Stripe redirects; SAQ A applicability requires merchant/assessor verification |
| **NDPA / NDPC GAID** | **NDPA 2023 & GAID (effective Sep 2025)** | `ndpc.gov.ng` | Applicable due to Nigerian operations & PII; legal DPO/CAR duties require legal counsel |

---

## 3. Scope, Verification Basis & Residual Limitations

- **Verified by:** Full `flowvo/` static and runtime build verification (`npx tsc --noEmit`, `npm run lint` with `0` errors, `next build` on `16.5.0` across 43 routes), full Vitest regression suite (`17/17` files, `123/123` tests passing including `phase5-security.test.ts`), PostgreSQL `prisma db push` + 161-invoice token backfill, and `npm audit --omit=dev` (`found 0 vulnerabilities`).
- **Not Tested / Untested Areas:**
  - Live production Vercel response headers, TLS ciphers, and DNS (`SPF`/`DKIM`/`DMARC`) — verify right after deploying to Vercel.
  - Neon PostgreSQL runtime role least-privilege inspection (`DATABASE_URL` user roles) and backup restore drill — requires owner Neon console access.
  - Automated DAST (OWASP ZAP) against deployed staging URL.

---

## 4. Vendor & Distribution Alignment Matrix

| Vendor | Actual Settlevo Channel / Integration | Applicable Guidance | Status & Evidence | External / Legal Action Required |
| :--- | :--- | :--- | :--- | :--- |
| **Google** | Web App + Android PWA / WebAPK (`manifest.json`, `sw.js`, `public-paths.ts`); **no** Google OAuth/Play Store binary in repo | Web PWA security, Android TWA Digital Asset Links only if packaged for Play Store | **Web PWA Verified**; TWA (`assetlinks.json`) **NOT APPLICABLE** unless Play Store AAB/TWA published | Set up `.well-known/assetlinks.json` + Play Store Data Safety form if releasing Android TWA |
| **Apple** | Safari / iOS Home-Screen Web App + Web Push (`vapid`) | iOS Safari Web Push / WebKit rules; App Store Review Guidelines **NOT APPLICABLE** (no native iOS binary) | **Web/PWA Verified**; App Store guidelines **NOT APPLICABLE** | Native App Store wrapper (if ever added) requires iOS review & in-app account deletion |
| **Microsoft** | GitHub repo + Microsoft SDL engineering practices; **no** Azure/Entra/Microsoft Store package in repo | Microsoft SDL threat modeling, secure coding, release gates | **SDL Applied** via threat model & release checklist; Azure/Entra **NOT APPLICABLE** | Enable GitHub branch protection, Dependabot, & secret scanning on repository |
| **Samsung** | Standard Android/Samsung Internet PWA browsing; **no** Samsung Knox SDK or MDM agent | Knox enterprise/device controls **NOT APPLICABLE** to a multi-tenant web app | **NOT APPLICABLE** (cannot claim "Knox certified") | None unless shipping enterprise Samsung Knox SDK integration |

---

## 5. Summary Release Recommendation

- **Current Recommendation:** **GO for Production / Staging Deployment (Verify Live Vercel Env Vars & Post-Deploy Headers)**
- **Mandatory Post-Deploy Checks for Owner:** Confirm all production Vercel environment variables (`CRON_SECRET`, `FIELD_ENCRYPTION_KEY`, `RESEND_WEBHOOK_SECRET`, `STRIPE_WEBHOOK_SECRET`, `TURNSTILE_SECRET_KEY`, `PLATFORM_ADMIN_*`), enable GitHub Branch Protection + Dependabot alerts, and probe DNS (`SPF`/`DKIM`/`DMARC`) + live HTTPS headers after push.
