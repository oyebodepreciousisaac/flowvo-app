# Settlevo (Flowvo) — Automated Testing Suite & QA Test Matrix

> **Testing Framework:** Vitest v2.1.9  
> **Latest Full Verification Run (`cd flowvo && npm test`):** **13 Test Files Passing | 90 of 90 Automated Tests Passing**  
> **Execution Duration:** ~173.5s (sequential files against live Neon PostgreSQL for integration slices)

---

## 1. QA Philosophy & Test Coverage Strategy

- **Unit & Domain Logic Testing:** Pricing math (`computeQuoteTotals`), business category defaults & preset parsing (`business-presets`), password complexity & hashing, currency formatting & FX conversion, timing-safe cryptographic comparisons.
- **Route & Database Integration Testing:** Live PostgreSQL operations via Prisma ORM covering registration, manual/public lead capture, draft quote creation & editing (`PATCH /api/quotes/[id]`), per-quote billing branching (`ON_ACCEPT` vs `ON_COMPLETE`), job completion auto-drafting, direct invoice creation (`POST /api/invoices`), and background cron queries.
- **Security & Settlement Testing:** Fail-closed Paystack/Stripe/Resend webhook signature verification, payment return URL server verification (`verifyAndConfirmInvoiceReturnPayment`), AES-256-GCM encryption at rest, IDOR checks on receipt upload, and PWA WebAPK public allowlist (`isPublicPath`).

---

## 2. Verified Test Suites Summary Matrix

| Suite File | Scope / Slice | Tests | Status | Execution Focus |
| :--- | :--- | :---: | :---: | :--- |
| `security-remediation.test.ts` | Security Remediation | 15 | **PASS** | Webhook signatures, return-payment server verification, AES key guard, receipt auth |
| `slice-a-payments.test.ts` | Payment Rails | 15 | **PASS** | Paystack subaccounts, Stripe checkout, payment idempotency, FX & formatting |
| `slice-d-security.test.ts` | Cryptography & Passwords | 9 | **PASS** | AES-256-GCM encryption/decryption, token entropy, password rules |
| `phase2-workflows.test.ts` | Generalization & Workflows | 8 | **PASS** | Quote pricing math, category presets, manual leads, draft edits, `ON_ACCEPT` vs `ON_COMPLETE`, direct invoice |
| `slice3.test.ts` | Quotation State Machine | 8 | **PASS** | Quote creation, accept/decline transitions, follow-up cron query |
| `pwa.test.ts` | Progressive Web App | 6 | **PASS** | Manifest validity, icon assets, service worker, offline fallback, WebAPK public paths |
| `slice7.test.ts` | Operational Hardening | 6 | **PASS** | `/api/health`, password change flow, dashboard action priority ordering |
| `slice1.test.ts` | Auth & Onboarding | 5 | **PASS** | Slug generation, password hashing, email simulation in test env |
| `slice6.test.ts` | Reputation & Reviews | 5 | **PASS** | Google review triggers, unsubscribe guards, review reminder cron |
| `slice2.test.ts` | Inbound Lead Intake | 4 | **PASS** | Honeypot checks, lead creation, activity logs |
| `slice4.test.ts` | Job Execution & Invoicing | 4 | **PASS** | Status transitions, sequential invoice numbering (`INV-XXX`) |
| `slice5.test.ts` | Invoice Lifecycle & Crons | 4 | **PASS** | Overdue invoice cron runner, Resend bounce webhook |
| `live-status.test.ts` | Live Sync API | 1 | **PASS** | Workspace badge counts & fingerprint computation |
| **TOTAL** | **13 Test Files** | **90** | **PASS** | **90 / 90 Passed (0 skipped, 0 failed)** |

---

## 3. Running Verification Locally

```bash
cd flowvo
npm test          # Full Vitest suite (13 files, 90 tests)
npm run build     # Next.js TypeScript + production bundle verification
npm run lint      # ESLint static checks
```
