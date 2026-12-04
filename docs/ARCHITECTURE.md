# Settlevo — System Architecture & Technical Specification

> **Classification:** Production Architecture & Engineering Specification  
> **Application Root:** `flowvo/` (`Next.js 16` App Router + `React 19` + `TypeScript` + `Prisma 5`)  
> **Target Audience:** Solo entrepreneurs and small custom-order, freelance, trade, and general service businesses

---

## 1. Executive System Overview

**Settlevo** (internal package `flowvo`) is an Order-to-Payment Operating System designed for solo operators and small custom-order and service-based businesses:

- **Handmade & Custom Orders:** Crocheters, fashion tailors, bakers, wig makers, and craft studios (`CUSTOM_ORDERS` -> defaults to `"Orders"` label and `"ON_ACCEPT"` billing).
- **Freelancers & Creatives:** Designers, developers, photographers, consultants (`FREELANCE` -> defaults to `"Projects"` and `"ON_COMPLETE"` billing).
- **Trades & Field Services:** Solar technicians, electricians, plumbers, AC technicians (`TRADES` -> defaults to `"Jobs"` and `"ON_COMPLETE"` billing).
- **General Services:** Tutors, coaches, event vendors, and growing solo service brands (`GENERAL` -> defaults to `"Orders & Jobs"` and `"ON_COMPLETE"` billing).

Settlevo avoids both rigid trades-only workflows and bloated enterprise CRM/POS inventory tooling, coordinating customer intake, catalog-assisted quoting, flexible billing, fulfilment tracking, payments, and review follow-up in one mobile-first PWA workspace.

---

## 2. High-Level Architecture

```
+-----------------------------------------------------------------------------------------+
|                                    SETTLEVO ARCHITECTURE                                |
+-----------------------------------------------------------------------------------------+
|  PUBLIC & OPERATOR SURFACES                                                             |
|  +------------------------+  +------------------------+  +---------------------------+  |
|  | Landing & Public Link  |  | Customer Portals       |  | Operator Workspace (PWA)  |  |
|  | /  |  /enquiry/[slug]  |  | /q/[token]             |  | Dashboard, Requests,      |  |
|  |                        |  | /invoices/view/[id]    |  | Quotes, Work, Invoices,   |  |
|  +-----------+------------+  | /invoices/[id]/print   |  | Reports, Settings         |  |
|              |               +-----------+------------+  +-------------+-------------+  |
+--------------|---------------------------|-----------------------------|----------------+
               | HTTPS                     | HTTPS                       | HTTPS
+--------------v---------------------------v-----------------------------v----------------+
|  NEXT.JS APP ROUTER LAYER (`flowvo/src/`)                                               |
|  +------------------------------------------------------------------------------------+ |
|  | Request Proxy (`src/proxy.ts`) + Public PWA Allowlist (`src/lib/public-paths.ts`): | |
|  | Security Headers (CSP, X-Frame-Options), Auth Cookie Guard, Public Asset 200 OK    | |
|  +------------------------------------------------------------------------------------+ |
|  | Business Logic & API Route Handlers:                                               | |
|  | * Category Presets (`business-presets.ts`) * Server Pricing + Split Deposits       | |
|  | * Dual Payment Rails (Paystack / Stripe)   * Bank Transfer + Receipt Proof Upload  | |
|  | * Resend Mail, WhatsApp & Web Push Alerts  * Multi-Period Business Reports             | |
|  |                                             * Weekly/Monthly/Quarterly/Yearly/Custom    | |
|  +------------------------------------------------------------------------------------+ |
+--------------|---------------------------------------------------------|----------------+
               | Prisma ORM Queries                                      | Webhooks
+--------------v---------------------------------+  +--------------------v----------------+
|  POSTGRESQL DATA LAYER (Neon)                  |  | EXTERNAL INTEGRATIONS               |
|  - Business, User, Session, PasswordResetToken |  | - Paystack (Subaccounts & Checkouts)|
|  - Lead, Quote, Job, Invoice, ReviewRequest    |  | - Stripe (Checkout Sessions)        |
|  - ActivityLog + AES-256-GCM Bank Vault        |  | - Resend (Transactional Emails)     |
+------------------------------------------------+----------------------------------------+
```

---

## 3. Core Order-to-Payment Lifecycle

1. **Request Capture:** Prospective customers submit `/enquiry/[businessSlug]` (dynamically adapted to `businessCategory`), OR the business owner logs WhatsApp/DM/walk-in requests directly with `POST /api/leads`.
2. **Flexible Quoting:** Operators compose itemized quotes from reusable `servicePresets` (`Business.servicePresets`) with optional discounts (`discountPence`), tax (`taxRateBps`), delivery fees (`deliveryFeePence`), turnaround notes, currency selection, and per-quote `billingMode` (`ON_ACCEPT` vs `ON_COMPLETE`). `DRAFT` quotes remain editable via `PATCH /api/quotes/[id]`.
3. **Acceptance & Billing Branch:** Accepting `/q/[quoteToken]` transitions `Quote` -> `ACCEPTED`, `Lead` -> `WON`, and creates a `Job` (displayed using `business.workLabel`).
   - If `billingMode === "ON_ACCEPT"`, an `Invoice` and optional Paystack/Stripe payment link are created immediately.
   - If `billingMode === "ON_COMPLETE"`, payment waits until the owner marks the order/job `COMPLETE`, which auto-drafts the `Invoice`.
4. **Direct Invoicing:** Owners can also bypass quoting/jobs and issue standalone invoices at `/invoices/new` (`POST /api/invoices`).
5. **Settlement & Reputation:** Invoices support online Paystack/Stripe checkouts, verified return URL settlement (`verifyAndConfirmInvoiceReturnPayment`), and direct bank transfers with customer receipt proof uploads. Settling an invoice queues post-payment Google review follow-ups.

---

## 4. Multi-Tenant Security & PWA Architecture

- **Tenant Scoping:** Every tenant record is foreign-keyed to `businessId` (`where: { id, businessId: session.user.businessId }`).
- **Fail-Closed Platform Owner Console (`/admin` & `/admin/login`):** Platform-wide telemetry (total businesses, users, multi-currency paid/unpaid invoice volume, recent events) requires either a signed `HttpOnly` `SameSite=Strict` `settlevo_admin_session` cookie issued via `/api/admin/auth/login` (`PLATFORM_ADMIN_USERNAME` + `PLATFORM_ADMIN_PASSWORD_HASH` with rate limiting and timing-safe checks) or a verified session matching `PLATFORM_ADMIN_EMAILS` via constant-time SHA-256 comparison (`src/lib/platform-admin.ts`). Unauthorized requests redirect immediately to `/admin/login`.
- **Request & Connection Pool Efficiency:** `getCurrentSession()` (`src/lib/auth.ts`) is deduplicated per SSR request with React `cache()`, and `LiveSyncProvider` polls `/api/live/status` on a 15-second cadence with visibility throttling while retaining sub-second cross-tab `BroadcastChannel` updates.
- **Encryption & Verification:** Bank details and gateway secret keys are encrypted at rest with **AES-256-GCM** (`src/lib/security.ts`). Paystack, Stripe, and Resend webhooks fail closed when signatures or secrets are missing.
- **PWA / Android WebAPK Installability:** `src/lib/public-paths.ts` ensures `/`, `/manifest.json`, `/sw.js`, `/offline.html`, and `/icons/*` serve HTTP 200 without auth redirects, and `next.config.ts` serves `manifest.json` with `application/manifest+json` so Chromium/Samsung Android browsers can trigger real WebAPK installation (`MobileInstallPrompt` + `triggerNativeInstall()`).
