# Settlevo — Future Product Direction, Launch Strategy & Prioritized Implementation Plan

> **Document Status:** Locked Strategic Reference & Implementation Hierarchy (Planning Only)  
> **Governance:** Every initiative below **MUST** follow the `dev` → Verify → Preview → Owner Approval → `main` release workflow (see `docs/DEPLOYMENT_GUIDE.md` and `AGENTS.md`). Do not implement unapproved items ahead of explicit owner instruction.  
> **Key Launch Milestones:**  
> - **Gated Waitlist Early Access:** Opens immediately once Live Paystack + Resend domain verification pass (`P0` below). Goal: personally onboard 30–50 early businesses via WhatsApp and scale toward the **first 1,000 founding businesses**.  
> - **Full Public Launch Target:** **Christmas Day — 25 December 2026**.

---

## 1. Product Positioning & Non-Negotiable Principles

Settlevo helps solo and small service-based businesses move away from scattered WhatsApp messages, manual quotes, handwritten records, bank-transfer screenshots, and disorganised customer tracking — **without becoming complicated accounting software**.

- **Primary Target Audience:**
  - Solar installation businesses
  - Electrical service providers
  - Air-conditioning (AC) technicians
  - Plumbing businesses
  - Independent technicians & field service professionals
  - Freelancers & custom-order small businesses
- **Core Product Principles:**
  1. Solve real, repeated customer problems based on observed behaviour (not guesses or feature bloat).
  2. Optimize the highest-frequency workflow first: creating and sharing a clean quote or invoice in **under 60 seconds** (target to validate).
  3. Mobile-first client & owner experience — customers view quotes, invoices, and receipts without creating an account.
  4. Client-owned data: CSV export & printable/PDF records stay first-class across every core table.
  5. Maintain strict multi-tenant security (`businessId` isolation), fail-closed payment verification, and additive-only non-destructive schema changes.

---

## 2. Current Verified Baseline (What Real Users Can Use Today vs. Remaining External Gaps)

### 2.1 Already Built & Verified in Production Code (`flowvo/src/`)

Real businesses can already register and run end-to-end customer operations using these working workflows:
- **Account & Workspace Onboarding:** Registration with business category/starter presets, WhatsApp/phone capture, compact collapsible 3-step launch checklist ([`SetupChecklistCard`](../flowvo/src/components/dashboard/SetupChecklistCard.tsx)), login, password reset, and encrypted settings.
- **Lead / Request to Paid Receipt Flow:** Public enquiry link (`/enquiry/[businessSlug]`), manual/WhatsApp request logging (`/leads`), itemized quotes (`/quotes/new`, presets, VAT/tax, discount, delivery, `ON_ACCEPT` / `ON_COMPLETE` / `SPLIT` billing), tokenized mobile customer quote approval (`/q/[quoteToken]`), active job tracking (`/jobs`), itemized invoices & **full-page A4 / mobile-optimized PDF receipts** (`/invoices/[id]/print`, `/invoices/view/[id]`).
- **Payments & Repeat Billing:** Direct bank transfer display + 1-tap copy + WhatsApp proof confirmation link, Paystack subaccount split settlement code & Stripe BYOK checkout support, repeat customer quick-fill (`/invoices/new`), 1-tap Duplicate / Bill Again (Quotes & Invoices), and post-send next-step guidance.
- **Data Portability, Compliance & Operations:** Formula-safe CSV exports across Requests, Quotes, Jobs, Invoices, and Reports ([`csv.ts`](../flowvo/src/lib/csv.ts)); public `/privacy` and `/terms` pages; offline PWA workspace sync queue; Shake-to-Report feedback; and `/admin` owner console telemetry + triage notes.

### 2.2 External Blockers Remaining Before Inviting External Users (`P0` Gate)

Until the three external setup items below are completed, external waitlist users **should not** be invited to live production:
1. **Paystack Live Activation (`sk_live_` / `pk_live_` + Webhook):** Paystack compliance approval + Live keys configured in Vercel Production + live webhook registered at `/api/webhooks/paystack`. *(Note: Direct Bank Transfer + WhatsApp proof works without Paystack Live, but online card/transfer/USSD payouts require Live keys.)*
2. **Resend Verified Domain (`EMAIL_FROM`):** Replace sandbox `onboarding@resend.dev` with a verified sending domain on Resend in Vercel Production (`EMAIL_FROM="Settlevo <noreply@...>"`), otherwise external customers and resetting users cannot receive emails.
3. **Vercel Preview vs. Production Branch Split:** Ensure Vercel **Preview** (`dev` branch) uses a non-production Neon `dev` branch while **Production** (`main`) uses Neon `main`. *(Localhost is already isolated onto Docker PostgreSQL on `localhost:5433`.)*

---

## 3. Prioritized Implementation Plan (Hierarchy of Importance)

Work strictly from **P0 → P4**, one initiative at a time on `dev`.

### Priority 0 (`P0`) — Launch Gate & First-Impression Verification *(Before Early-Access Invites)*

| # | Initiative | Problem Solved | Key Deliverables | Measurable Success Target |
| :--- | :--- | :--- | :--- | :--- |
| **P0.1** | Live Paystack & Resend Go-Live Verification | Prevents failed external emails and unrouted online checkouts | Configure Vercel Production `EMAIL_FROM`, `pk_live_`/`sk_live_`, live Paystack webhook; verify `/api/health` (`paystackMode: "live"`); run live ₦100 end-to-end test payment | 100% live email delivery + 1 real ₦100 Paystack payment confirmed `PAID` via webhook & PDF receipt |
| **P0.2** | Mobile Browser & Real-Device A4 Print QA | Ensures every screen and PDF receipt renders cleanly on Android/iOS phones | Visual mobile & PDF print check across `/dashboard`, `/quotes/new`, `/q/[token]`, `/invoices/view/[id]`, `/invoices/[id]/print` | Zero clipped columns or broken layouts at `360px`–`430px` and clean 1-page A4 print output |

---

### Priority 1 (`P1`) — First-60-Seconds Activation & Onboarding *(First 30–50 Early-Access Users)*

| # | Initiative | Problem Solved | Key Deliverables | Measurable Success Target |
| :--- | :--- | :--- | :--- | :--- |
| **P1.1** | Funnel Event Telemetry & Activation Definition | Distinguishes mere signups from businesses that actually send a quote/invoice and record payment | Lightweight server-side funnel event logging (`business_setup`, `first_request`, `first_quote_sent`, `first_invoice_sent`, `first_payment_recorded`) + cohort activation view on `/admin` | Track exact % of signups reaching 1st sent document & 1st paid invoice |
| **P1.2** | 60-Second Guided First Quote / Invoice Experience | Reduces hesitation when a tradesperson signs up for the first time | Actionable empty states with 1-click sample/preset start, faster Quotes customer selector parity (create/pick customer inline without leaving `/quotes/new`), mobile form ergonomics pass | Median time from signup/login to first shared quote/invoice ≤ 60s in live observation |
| **P1.3** | Hands-On Onboarding Playbook Support Tools | Supports personal WhatsApp onboarding of first 30–50 waitlist users | Admin quick-filter for stalled signups (`0 quotes after 24h`) + contextual 1-click WhatsApp support check-in template inside `/admin` | Enable personal follow-up with first 30–50 founding businesses |

---

### Priority 2 (`P2`) — Repeat Usage, Customer History & Payment Reconciliation *(First 100–1,000 Founding Users)*

| # | Initiative | Problem Solved | Key Deliverables | Measurable Success Target |
| :--- | :--- | :--- | :--- | :--- |
| **P2.1** | Customer History & Relationship Summary | Tradespeople struggle to see a repeat client's full quote/job/payment history in one place | Unified Customer Summary panel (all quotes, jobs, invoices, total paid, and open balance grouped per customer phone/email without adding accounting complexity) | Users view repeat customer balances & history in ≤ 2 taps |
| **P2.2** | Partial Payment & Balance Reconciliation Clarity | Service jobs frequently involve multiple cash/transfer installments before final completion | Clean payment ledger entries (recording installment/deposit receipts clearly against an invoice/job while preserving `PAID` idempotency and remaining balance calculation) | Zero manual spreadsheet reconciliation for split/installment jobs |
| **P2.3** | Activity-Aware 7-Day Email & Reminder Sequence | Dormant signups and forgotten unpaid invoices lose value silently | Upgrade `/api/cron/onboarding-nudge` based on P1 funnel data (7-day activity-aware helpful nudges, never spam) + simple 1-tap overdue reminder cadence | Measurable lift in Day-7 active retention and faster invoice collection |

---

### Priority 3 (`P3`) — Structured Feedback Loop, Social Proof & Growth Engine *(Path to 1,000 Founding Businesses)*

| # | Initiative | Problem Solved | Key Deliverables | Measurable Success Target |
| :--- | :--- | :--- | :--- | :--- |
| **P3.1** | Structured Feature Voting & Active-User Interview Log | Prevents building features by loudest request instead of underlying problem | Lightweight `/admin` problem-tag taxonomy + interview tracker for first 20 highly active users (months 1–4) | 20 structured active-user interviews logged with actionable problem tags |
| **P3.2** | Consent-Gated Testimonial & Case-Study Pipeline | Builds credible trust without ever manufacturing fake reviews | Opt-in testimonial permission flag on `TESTIMONIAL` feedback (only published with explicit user consent + verifiable quotes) | Verified authentic founding-business stories ready prior to public launch |
| **P3.3** | SEO Trade Landing Pages & Distribution Readiness | Captures search intent from solar, electrical, AC, plumbing, and freelance businesses | Keyword-researched, genuine workflow pages tailored by trade + fast waitlist/early-access conversion tracking (`utm_*` + `acquisitionSource`) | Measurable organic signups with full source attribution in `/admin` |

---

### Priority 4 (`P4`) — Public Launch Hardening & App Store Preparation *(Before 25 December 2026)*

| # | Initiative | Problem Solved | Key Deliverables | Measurable Success Target |
| :--- | :--- | :--- | :--- | :--- |
| **P4.1** | Distributed Rate Limiting & Production Observability | In-memory rate limits reset across serverless instances under scale | Migrate `rateLimit()` to shared Redis/Upstash or DB-backed sliding window + structured error/webhook alerting | Zero per-instance rate-limit bypasses under concurrent load |
| **P4.2** | End-to-End Browser Regression Suite & Backup Drills | Ensures core money & mobile flows never regress at scale | Automated Playwright E2E suite (register → quote → accept → pay → A4 PDF) + verified Neon PITR backup/restore drill | 100% E2E pass in CI + documented restore test |
| **P4.3** | Native Mobile Packaging & Store Submission Review | PWA installation alone does not satisfy Apple App Store / Google Play guidelines | Evaluate Capacitor / TWA Android build, app signing, store screenshots, metadata, and compliance review | Store-ready packages submitted cleanly ahead of Dec 25, 2026 launch |

---

## 4. Mandatory Pre-Coding Checklist for Every Initiative

Before writing code on any `P1`–`P4` item above (per Section 16):
1. Confirm the specific user problem, affected persona, and existing code paths inspected (`flowvo/src/` & `flowvo/prisma/schema.prisma`).
2. Document security, tenant isolation, payment integrity, and schema impact (additive-only migrations).
3. Implement on `dev` → verify (`npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build`) → test on Vercel **Preview** (`dev` Neon DB).
4. Obtain explicit owner approval before merging `dev` → `main`.
