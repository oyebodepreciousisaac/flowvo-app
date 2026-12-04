# Settlevo — Product Case Study

> **Product:** Settlevo (app directory `flowvo/` for Vercel deployment)  
> **Audience:** Solo Entrepreneurs, Custom-Order Makers, Freelancers & Field Service Providers  
> **Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, PostgreSQL (Neon), Prisma ORM, Tailwind CSS, Paystack, Stripe, Resend

---

## 1. The Operational Problem

Independent service providers and made-to-order entrepreneurs (crocheters, fashion tailors, bakers, designers, developers, solar and plumbing technicians) frequently manage their entire customer lifecycle inside scattered chat threads, voice notes, and spreadsheets:

1. **Fragmented Request Intake:** Customer inquiries arriving via Instagram DMs, WhatsApp, phone calls, or word-of-mouth sit untracked alongside personal chats.
2. **Informal Quotes & Rework:** Sending unstructured text estimates makes pricing ambiguous, forgets delivery or tax breakdowns, and leaves acceptance unrecorded.
3. **Rigid Billing Mismatches:** Custom-order makers often collect payment upfront upon order acceptance, whereas freelance creatives and field technicians typically invoice after work is delivered or completed.
4. **Payment Reconciliation Friction:** Manual bank transfers require sharing account details repeatedly and matching screenshots by hand, while international clients need card checkout options.

---

## 2. How Settlevo Solves It

Settlevo organizes the commercial journey inside one mobile-first PWA and desktop workspace:

- **Adaptive Business Workspace:** Onboarding lets owners select their category (`CUSTOM_ORDERS`, `FREELANCE`, `TRADES`, or `GENERAL`), configuring neutral or domain-matched work labels (`Orders`, `Projects`, `Jobs`, `Orders & Jobs`), category starter presets, and default billing timing (`ON_ACCEPT` vs `ON_COMPLETE`).
- **Fast Capture & Quotation:** Owners capture customer inquiries via a branded public enquiry link (`/enquiry/[businessSlug]`) or fast manual `+ New Request` entry, then build itemized quotes from their saved Service & Item Catalog with optional discounts, tax %, delivery fees, notes, and per-quote payment timing.
- **Direct Invoicing & Flexible Payments:** Direct invoices (`/invoices/new`) handle standalone billing in seconds. Every invoice supports both direct bank transfers (with NUBAN verification & customer proof upload) and online card/transfer checkouts via Paystack Subaccounts and Stripe.
- **Mobile-First Operator Experience:** Money-first dashboard KPIs (`Unpaid / Owed`, `Paid This Month`, `Open Quotes`, `Active Work`), compartmentalized accordion Settings, clean action menus (`More ▾`), and installable Android WebAPK / mobile PWA access.

---

## 3. Architecture & Quality Safeguards

- **Server-Side Revenue Math:** Shared `computeQuoteTotals` pricing logic prevents client-tampered totals and computes integer minor-unit calculations cleanly.
- **Verified Settlement Transitions:** Payment return URLs verify gateway settlement server-side via Paystack/Stripe APIs rather than trusting query parameters, and webhooks fail closed on missing or invalid signatures.
- **Automated Regression Suite:** Verified end-to-end with Vitest covering pricing calculations, tenant scoping, webhook signatures, payment idempotency, draft quote edits, direct invoices, and PWA manifest/routing contracts.
