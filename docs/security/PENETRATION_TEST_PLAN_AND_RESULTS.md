# Settlevo — Penetration Test Plan & Baseline Verification Results

> **Assessment Date:** December 4, 2026  
> **Scope Boundary:** Local source code & synthetic Vitest verification harness only (`flowvo/`). Live Vercel production and third-party APIs (Paystack, Stripe, Resend, Neon console) were **NOT** actively probed.

---

## 1. Safe Penetration Test Plan (Authorized Local / Synthetic Only)

| Test ID | Target Flow / Endpoint | Attack Technique (Synthetic Only) | Expected Secure Behavior | Current Baseline Result |
| :--- | :--- | :--- | :--- | :---: |
| **PT-01** | `POST /api/quotes/[quoteToken]/accept` | Call twice using valid `quoteToken` without session cookies | Never leak `Business` secrets or `pushSubscriptions`; return minimal DTO | **PASS (`SET-SEC-001`, `phase5-security.test.ts`)** |
| **PT-02** | `GET /invoices/view/[id]` & `/invoices/[id]/print` | Access invoice HTML without auth knowing only internal CUID | Require cryptographic capability token (or owner session on `/print`) | **PASS (`SET-SEC-002`, code + `phase5-security.test.ts` + backfill)** |
| **PT-03** | `POST /api/webhooks/resend` | Replay `email.bounced` payload targeting victim email without `invoiceId` in non-prod | Reject missing secret/invalid Svix sig; scope strictly to single tenant | **PASS (`SET-SEC-003`, `phase5-security.test.ts` + `slice5.test.ts`)** |
| **PT-04** | `POST /api/webhooks/paystack` & `/stripe` | Send malformed `t=abc` Stripe timestamp; missing currency; Paystack undefined ref | Reject non-numeric timestamp, empty currency, pre-sig DB query | **PASS (`SET-SEC-004`, `SET-SEC-005`, `phase5-security.test.ts`)** |
| **PT-05** | Concurrent Webhook + `?paid=true` | Simultaneous settlement triggers on same unpaid invoice | Atomic `PAID` lock guarantees exactly 1 email & 1 review request | **PASS (`SET-SEC-006`, `phase5-security.test.ts` + `slice-a-payments.test.ts`)** |
| **PT-06** | `isSameOrigin()` CSRF Guard | Supply spoofed `Origin: https://app.settlevo.com.evil.com` against `NEXTAUTH_URL` | Exact `.origin` equality rejects spoofed suffix domains | **PASS (`SET-SEC-007`, `phase5-security.test.ts`)** |
| **PT-07** | Quote/Invoice State Transitions | Call `decline` on `ACCEPTED` quote; call `currency` patch on `PAID` invoice | HTTP `409 Conflict`; immutable financial state after payment | **PASS (`SET-SEC-008`, code verified + workflow tests)** |
| **PT-08** | `POST /api/notifications/push` | Register `endpoint: "http://169.254.169.254/latest/meta-data/"` as tenant | Reject non-HTTPS / private IPs / unknown push hosts with `400`/`422` | **PASS (`SET-SEC-009`, `phase5-security.test.ts`)** |
| **PT-09** | `/login?callbackUrl=...` | Authenticate with `callbackUrl=https://evil.example` | Reject external URL; redirect safely to `/dashboard` | **PASS (`SET-SEC-011`, `phase5-security.test.ts`)** |
| **PT-10** | Tenant Cross-Access (`Business A` -> `Business B`) | Attempt `GET`/`PATCH`/`POST`/`DELETE` across leads, quotes, jobs, invoices, notifications | HTTP `404` / `403` via server-side `businessId` check | **PASS** (Static & test verified) |
| **PT-11** | `/admin` & `/api/admin/auth/login` | Brute force >5 logins; access `/admin` unauthenticated or as non-admin tenant | `429 Retry-After` after 5 tries; redirect non-admin to `/admin/login` | **PASS** (`platform-admin.test.ts` + static verified) |
| **PT-12** | Live Production Host Dynamic Scan (ZAP / TLS / DNS) | Active header, TLS cipher, and DNS (`SPF`/`DKIM`/`DMARC`) verification | Valid TLS 1.2/1.3, HSTS, strict CSP, clean DNS records | **NOT TESTED** (Requires owner prod target sign-off) |

---

## 2. Executed Local Post-Remediation Verification (Observed December 4, 2026)

| Command (`cd flowvo`) | Scope Covered | Result | Notes |
| :--- | :--- | :---: | :--- |
| `npx tsc --noEmit` | Full TypeScript compilation across `flowvo/src` | **PASS** | 0 errors |
| `npm run lint` | ESLint static rules | **PASS** | 0 errors, 34 pre-existing warnings |
| `npm run build` | Next.js `16.5.0` (Turbopack) production bundle + 43 static/dynamic routes | **PASS** | Compiled cleanly |
| `npm test` (`vitest run`) | All 17 suites (incl. `phase5-security`, `security-remediation`, `platform-admin`, `notifications`, `reports`, `slice1..7`) | **PASS** | `17 / 17` files, `123 / 123` tests passing (`0` failed, `0` skipped, `164.25s`) |
| `npm audit --omit=dev` | Production runtime dependencies | **PASS** | **`found 0 vulnerabilities`** |

---

## 3. Residual Limitations

- `PT-12` (live Vercel runtime TLS/headers/DNS SPF/DKIM/DMARC probing) and Neon console DB role audits remain **NOT TESTED** from this local verification workspace and require post-deploy validation against the live deployment.
