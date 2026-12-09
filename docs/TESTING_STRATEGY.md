# Settlevo — Automated Testing Suite & QA Test Matrix

> **Testing Framework:** Vitest v2.1.9  
> **Latest Full Verification Run (`cd flowvo && npm test`):** **21 Test Files Passing | 165 of 165 Automated Tests Passing**  
> **Execution Duration:** ~184.30s (sequential files against live PostgreSQL for integration slices)

---

## 1. QA Philosophy & Test Coverage Strategy

- **Unit & Domain Logic Testing:** Pricing math (`computeQuoteTotals`), business category defaults & preset parsing (`business-presets`), password complexity & hashing, currency formatting & FX conversion, timing-safe cryptographic comparisons.
- **Route & Database Integration Testing:** Live PostgreSQL operations via Prisma ORM covering registration, manual/public lead capture, draft quote creation & editing (`PATCH /api/quotes/[id]`), per-quote billing branching (`ON_ACCEPT` vs `ON_COMPLETE`), job completion auto-drafting, direct invoice creation (`POST /api/invoices`), and background cron queries.
- **Security & Settlement Testing:** Fail-closed Paystack/Stripe/Resend webhook signature verification, payment return URL server verification (`verifyAndConfirmInvoiceReturnPayment`), AES-256-GCM encryption at rest, IDOR checks on receipt upload, and PWA WebAPK public allowlist (`isPublicPath`).

---

## 2. Verified Test Suites Summary Matrix

| Suite File | Scope / Slice | Tests | Status | Execution Focus |
| :--- | :--- | :---: | :---: | :--- |
| `phase5-security.test.ts` | Phase 5 Security Regression Suite | 14 | **PASS** | Secret-leak stripping, `invoiceToken` paths, Resend Svix & tenant isolation, Stripe `NaN`/rotation, atomic lock, exact-origin CSRF, Web Push SSRF, magic bytes, XSS/redirects, tutorial dismiss CSRF/auth |
| `security-remediation.test.ts` | Security Remediation | 15 | **PASS** | Webhook signatures, return-payment server verification, AES key guard, receipt auth |
| `slice-a-payments.test.ts` | Payment Rails | 15 | **PASS** | Paystack subaccounts, Stripe checkout, payment idempotency, FX & formatting |
| `slice-d-security.test.ts` | Cryptography & Passwords | 9 | **PASS** | AES-256-GCM encryption/decryption, token entropy, password rules |
| `phase2-workflows.test.ts` | Generalization & Workflows | 11 | **PASS** | Quote pricing & split math, category presets, manual leads, draft edits, `ON_ACCEPT`/`ON_COMPLETE`/`SPLIT` (80/20), direct invoice |
| `slice3.test.ts` | Quotation State Machine | 8 | **PASS** | Quote creation, accept/decline transitions, follow-up cron query |
| `pwa.test.ts` | Progressive Web App & Offline Queue | 12 | **PASS** | Manifest validity, icon assets, service worker (`v10`), branded `offline.html`, WebAPK public paths, offline action queue & sync |
| `slice7.test.ts` | Operational Hardening | 6 | **PASS** | `/api/health`, password change flow, dashboard action priority ordering |
| `slice1.test.ts` | Auth & Onboarding | 5 | **PASS** | Slug generation, password hashing, email simulation in test env |
| `slice6.test.ts` | Reputation & Reviews | 5 | **PASS** | Google review triggers, unsubscribe guards, review reminder cron |
| `slice2.test.ts` | Inbound Lead Intake | 4 | **PASS** | Honeypot checks, lead creation, activity logs |
| `slice4.test.ts` | Job Execution & Invoicing | 4 | **PASS** | Status transitions, sequential invoice numbering (`INV-XXX`) |
| `slice5.test.ts` | Invoice Lifecycle & Crons | 4 | **PASS** | Overdue invoice cron runner, Resend bounce webhook |
| `notifications.test.ts` | Notifications & Web Push | 3 | **PASS** | Plain-English formatting, persistent delete, tenant isolation, push JSON validation |
| `reports.test.ts` | Business Reports | 5 | **PASS** | Weekly, monthly, quarterly, yearly & custom date reports, repeat buyers, top customers & services |
| `platform-admin.test.ts` | Platform Owner Auth & Allowlist | 12 | **PASS** | Fail-closed email allowlist, base64/raw bcrypt verification, HMAC session tokens, `/admin` routes |
| `growth-feedback.test.ts` | Feedback, Shake-to-Report & Admin Triage | 9 | **PASS** | Feedback auth/CSRF/isolation, shake reports, admin notes & `resolvedAt`, onboarding cron auth |
| `invoice-print-and-format.test.ts` | Printable Invoice, Words & QR | 7 | **PASS** | `STL-` refs, doc type labels, URL/logo XSS guards, `formatAmountInWords`, offline QR SVG |
| `launch-readiness.test.ts` | Paystack, Email, CSV & Legal Routes | 9 | **PASS** | Live/test Paystack key mode, bank JSON vs notes parsing, Nigerian banks fallback, payment warnings, Resend error & Flowvo prefix scrubbing, password reset token rejection, CSV formula-injection neutralization, `/privacy` & `/terms` public access |
| `live-status.test.ts` | Live Sync API | 1 | **PASS** | Workspace badge counts & fingerprint computation |
| **TOTAL** | **21 Test Files** | **165** | **PASS** | **165 / 165 Passed (0 skipped, 0 failed)** |

---

## 3. Running Verification Locally

```bash
cd flowvo
npm test          # Full Vitest suite (17 files, 125 tests)
npm run build     # Next.js TypeScript + production bundle verification
npm run lint      # ESLint static checks
```
