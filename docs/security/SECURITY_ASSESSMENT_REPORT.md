# Settlevo — Comprehensive Baseline Security Assessment Report

> **Assessment Date:** December 4, 2026  
> **Application Root:** `flowvo/` (`settlevo@0.1.0`, commit `df20005` baseline)  
> **Status:** **NO-GO for external assurance claims / CONDITIONAL-GO for beta pending P0 & P1 remediation**

---

## 1. Executive Security Summary

Settlevo (`flowvo/`) demonstrates solid foundational engineering in several high-risk areas: authenticated tenant API routes enforce server-side `businessId` scoping, user passwords use `bcryptjs` cost 12 with timing-safe login dummy-hash protection, sensitive gateway keys are encrypted at rest with AES-256-GCM when `FIELD_ENCRYPTION_KEY` is configured, and payment return URLs verify settlement with Paystack/Stripe servers rather than trusting `?paid=true`.

However, this comprehensive read-only baseline assessment (Phases 0–4) confirmed **18 distinct security findings**: **1 Critical (P0)**, **9 High (P1)**, **7 Medium (P2)**, and **1 Low (P3)**.

**Most Urgent Risks Requiring Immediate Remediation Before Scaling:**
1. **`SET-SEC-001` (Critical):** `POST /api/quotes/[quoteToken]/accept` returns the full unprojected `quote` object (including `business.paystackSecretKey`, `stripeSecretKey`, `paymentDetails`, `pushSubscriptions`, and `lead` PII) when called on an already-accepted quote.
2. **`SET-SEC-002` (High):** Public `/invoices/view/[id]` and `/invoices/[id]/print` expose customer PII and business settlement bank details using only the internal `Invoice.id` (`cuid`) without a high-entropy capability token.
3. **`SET-SEC-003..006` (High):** Webhook & payment-processing hardening gaps — Resend cross-tenant bounce updates (`SET-SEC-003`), Paystack pre-signature DB query & `undefined` reference matching (`SET-SEC-004`), Stripe `NaN` timestamp drift bypass & session ID lookup mismatch (`SET-SEC-005`), and TOCTOU duplicate payment processing (`SET-SEC-006`).
4. **`SET-SEC-007..009` (High):** Prefix-matchable `isSameOrigin()` CSRF bypass (`SET-SEC-007`), quote/invoice state-machine corruption (`SET-SEC-008`), and authenticated blind SSRF via Web Push `endpoint` URLs (`SET-SEC-009`).
5. **`SET-SEC-010` (High):** 4 vulnerable production dependencies identified by `npm audit --omit=dev` (`next@16.3.6`, `zod@4.6.5`, `source-map-js@1.2.1`, `nodemailer@10.0.12`).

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

- **Verified by:** Full static code review of all routes (`flowvo/src/app/api/**`), pages, request proxy (`src/proxy.ts`), config (`next.config.ts`, `vercel.json`, `public/sw.js`), schema (`prisma/schema.prisma`), dependency tree (`npm audit --omit=dev`, `npm ls`), and Vitest suite execution (`16/16` files, `110/110` tests passing at commit `df20005`).
- **Not Tested / Untested Areas:**
  - Live production Vercel response headers, TLS ciphers, and DNS (`SPF`/`DKIM`/`DMARC`) — excluded by read-only scope.
  - Neon PostgreSQL runtime role least-privilege inspection (`DATABASE_URL` user roles) and backup restore drill — requires owner Neon console access.
  - Automated SAST (CodeQL/Semgrep) and DAST (OWASP ZAP) scans — not installed in current Windows workspace.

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

- **Current Recommendation:** **CONDITIONAL NO-GO for broad public launch / Remediation Sprint Required first**
- **Mandatory Go Criteria:** Resolve **`SET-SEC-001` (P0)** and **`SET-SEC-002` through `SET-SEC-010` (P1)** with failing-then-passing regression tests, upgrade `next` & `zod`, enable GitHub secret/branch protections, and confirm production Vercel environment variables (`CRON_SECRET`, `FIELD_ENCRYPTION_KEY`, `RESEND_WEBHOOK_SECRET`, `STRIPE_WEBHOOK_SECRET`, rotated `PLATFORM_ADMIN_*`).
