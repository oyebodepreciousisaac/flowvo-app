# Settlevo — Security Scope & Rules of Engagement

> **Document Status:** Active Baseline (Phase 0–4 Assessment)  
> **Assessment Date:** December 4, 2026  
> **Application Root:** `flowvo/` inside `lead-to-cash-automation-project`  
> **Governing Instruction:** [`docs/SETTLEVO_FULL_SECURITY_ASSESSMENT_PROMPT.md`](../SETTLEVO_FULL_SECURITY_ASSESSMENT_PROMPT.md) and [`docs/SETTLEVO_ANTIGRAVITY_OPERATING_PROTOCOL.md`](../SETTLEVO_ANTIGRAVITY_OPERATING_PROTOCOL.md)

---

## 1. Purpose & Assessment Boundaries

This document establishes the authorized scope, rules of engagement, safety boundaries, and evidence standards governing Settlevo's ongoing security engineering programme.

**Important Limitation Statement:** This security programme is operated by an AI-assisted security engineering workflow using repository inspection, dependency auditing, architectural threat modeling, and automated regression testing. It is **not** a staffed 24/7 Security Operations Center (SOC), licensed Qualified Security Assessor (QSA), accredited certification body, or substitute for an independent human penetration test.

---

## 2. Authorized Target Environments & Scope

| Target | Location / Identifier | Environment Type | Authorized Activity | Exclusions |
| :--- | :--- | :--- | :--- | :--- |
| **Source Repository** | `c:\Users\THE LAPTOP STORE\Desktop\lead-to-cash-automation-project` (`flowvo/`) | Local Git Workspace (`main`) | Full static code review, configuration inspection, dependency audit (`npm audit`, `npm ls`), Git secret-history verification | No reading/printing `.env*` secrets into outputs, commits, or docs |
| **Automated Test Harness** | `cd flowvo && npm test` (Vitest `2.1.9`) against configured test DB | Isolated Automated Verification | Executing existing & synthetic regression suites (`tsc`, `eslint`, `next build`, `vitest run`) | No destructive database `DROP`/`TRUNCATE` or customer data modification |
| **Local Dev Instance** | `http://localhost:3000` (when started locally) | Local Development | Passive/controlled synthetic-account testing only | Never run DoS/flooding traffic |
| **Live Production Hosting** | Vercel deployment (Root Directory: `flowvo`) `[UNKNOWN exact public domain in tracked config]` | Live Production | **Read-only by default — NO active probing, fuzzing, or exploit attempts** | Explicitly excluded from active penetration testing without written owner test window & target confirmation |
| **Third-Party Providers** | Neon PostgreSQL, Paystack, Stripe, Resend, Cloudflare Turnstile | External Subprocessors | Configuration & integration code inspection only | **Strictly out-of-scope** for active scanning, credential probing, or live payment charges |

---

## 3. Verified Technology Stack (Current Repository Evidence)

All stack claims below are **[VERIFIED]** directly against `flowvo/package.json`, `flowvo/prisma/schema.prisma`, `flowvo/next.config.ts`, `flowvo/vercel.json`, and `flowvo/src/`:

- **Runtime & Package Manager:** Node.js `v24.21.0`, npm `11.19.0`
- **Framework:** Next.js `16.3.6` (App Router + Turbopack + `src/proxy.ts` request gating), React `19.2.8`, TypeScript `^5`
- **Database & ORM:** PostgreSQL (Neon Serverless pooled `DATABASE_URL` + `DIRECT_URL`), Prisma ORM `5.22.0` (`pg` driver)
- **Authentication & Sessions:** Custom `bcryptjs` (`3.0.3`, cost 12) + DB-backed `Session` cookie (`settlevo_session`, 30-day expiry) + HMAC-signed `HttpOnly` `SameSite=Strict` `settlevo_admin_session` cookie (8-hour expiry) for `/admin`
- **Validation & Cryptography:** `zod` `4.6.5`, Node `crypto` AES-256-GCM (`FIELD_ENCRYPTION_KEY`) & HMAC-SHA256/SHA512
- **Payments:** Paystack (`api.paystack.co`, subaccount split + BYOK secret support) & Stripe (`api.stripe.com`, Checkout Sessions)
- **Messaging & Notifications:** Resend REST API (`api.resend.com`) with `nodemailer` (`10.0.12`) SMTP/dev fallback; `web-push` (`4.0.0`, VAPID); client `wa.me` WhatsApp deep-links
- **Bot Defense:** Optional Cloudflare Turnstile (`challenges.cloudflare.com`) + honeypot field + in-memory rate limiter (`src/lib/security.ts`)
- **Scheduled Jobs:** Vercel Cron (`flowvo/vercel.json`: `/api/cron/quote-followup`, `/api/cron/invoice-overdue`, `/api/cron/review-reminder`)

---

## 4. Prohibited Activities

The following remain strictly prohibited across all assessment phases:
1. Denial-of-service, load flooding, or resource exhaustion against live Vercel or Neon services.
2. Credential stuffing, password spraying, or real-account brute force.
3. Accessing, exporting, or printing real business owner or customer records, `.env` secrets, API keys, or webhook secrets.
4. Triggering real card charges, bank transfers, or live Paystack/Stripe settlement events.
5. Running destructive migrations or modifying production data without explicit change-control approval and verified backup/rollback.

---

## 5. Change-Control Rules

- **Baseline First (Phases 0–4):** Zero modifications to `flowvo/src/` or `flowvo/prisma/` during initial discovery and assessment.
- **Remediation (Phase 5+):** Group findings by `P0/Critical`, `P1/High`, `P2/Medium`, and `P3/Low`; implement smallest safe changes with failing-then-passing regression tests; pass `tsc --noEmit`, `eslint`, `next build`, and `vitest run` before closing any finding.
- **Approval Gates:** Any database schema migration (`prisma migrate` / `db push`), secret rotation, production env var change, payment-gateway contract change, or lockout-risk policy change requires explicit owner sign-off.
