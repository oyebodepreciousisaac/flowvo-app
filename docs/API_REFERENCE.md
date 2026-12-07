# Settlevo — API Reference Manual

> **Base URL (Local):** `http://localhost:3000/api`  
> **Base URL (Production):** `https://<domain>/api`  
> **Content-Type:** `application/json`

---

## 1. Authentication Endpoints

### 1.1 Register Business & Owner User
- **Method:** `POST`
- **Route:** `/api/auth/register`
- **Access:** Public (Rate-limited; Same-Origin)
- **Request Body:**
  ```json
  {
    "businessName": "Yarn & Craft Studio",
    "businessCategory": "CUSTOM_ORDERS",
    "email": "owner@studio.com",
    "phone": "+2348030000000",
    "acquisitionSource": "Instagram",
    "password": "StrongPassword123!",
    "confirmPassword": "StrongPassword123!"
  }
  ```
- **Behavior:** Hashes password (`bcrypt` 12 rounds), creates `Business` with starter category defaults (`workLabel`, `defaultBillingMode`, `servicePresets`), optional `acquisitionSource`, and `User`, sets `httpOnly` cookie `settlevo_session`, and dispatches the non-blocking Day 0 welcome email.

### 1.2 Login / Logout / Password Reset / Change Password
- `POST /api/auth/login` — Email/password login (`settlevo_session` cookie).
- `POST /api/auth/logout` — Clears session row & cookie.
- `POST /api/auth/forgot-password` — Generates 256-bit `PasswordResetToken` & dispatches reset email.
- `POST /api/auth/reset-password` — Consumes reset token and updates password hash.
- `POST /api/auth/change-password` — Authenticated password change.

---

## 2. Public Enquiry & Customer Portals

### 2.1 Submit Public Customer Enquiry
- **Method:** `POST`
- **Route:** `/api/enquiry/[businessSlug]`
- **Access:** Public (Honeypot protected; optional Turnstile verification; IP rate-limited)
- **Request Body:**
  ```json
  {
    "firstName": "Amaka",
    "lastName": "Okafor",
    "phone": "+2348030000000",
    "email": "amaka@example.com",
    "serviceType": "Custom Crochet Cardigan",
    "description": "Cream & sage medium size, needed by Friday.",
    "source": "Instagram / TikTok",
    "website": ""
  }
  ```
- **Behavior:** Validates payload with Zod, creates `Lead` with `status: "NEW"`, emails acknowledgment + business notification, logs `ActivityLog`.

### 2.2 Public Customer Quote Portals & Actions
- `GET /q/[quoteToken]` — Server-rendered customer quotation page showing itemized lines, subtotal, discount, tax, delivery fee, notes, and acceptance controls.
- `POST /api/quotes/[id]/accept` — Public (by `quoteToken`) or Authenticated (by quote `id`): transitions `Quote` -> `ACCEPTED`, `Lead` -> `WON`, creates `Job`. When `quote.billingMode === "ON_ACCEPT"`, immediately creates a `FULL` `Invoice` + payment link; when `"SPLIT"`, immediately creates a `DEPOSIT` `Invoice` for `quote.depositPercent`%; when `"ON_COMPLETE"`, defers invoice creation until work completion.
- `POST /api/quotes/[id]/decline` — Public (by `quoteToken`) or Authenticated (by quote `id`): transitions `Quote` -> `DECLINED`, `Lead` -> `LOST`.
- `POST /api/quotes/[id]/receipt` — Public (by `quoteToken`) or Authenticated (by quote `id`): records bank-transfer receipt proof (`senderName`, `bankName`, `reference`, optional image upload validated by magic bytes / MIME / max 2MB).

---

## 3. Authenticated Business Operations

All routes below enforce active `getCurrentSession()`, strict `businessId` tenant scoping, and Same-Origin CSRF validation on mutations.

### 3.1 Leads / Customer Requests
- `GET /api/leads` — Paginated lead listing supporting `?q=`, `?status=`, `?page=`, `?limit=`.
- `POST /api/leads` — Manually create a lead (`customerName`, `phone`, `email`, `serviceType`, `description`, `source?`) from phone calls, DMs, WhatsApp, or walk-ins.
- `PATCH /api/leads/[id]` — Update lead status manually.

### 3.2 Quotes
- `POST /api/quotes` — Create a `DRAFT` quote with server-computed `computeQuoteTotals` (`lineItems`, `discountPence`, `taxRateBps`, `deliveryFeePence`, `notes`, `billingMode`, optional `depositPercent` 1–99 when `SPLIT`, `currency`).
- `PATCH /api/quotes/[id]` — Edit a `DRAFT` quote's line items, fees, notes, currency, `billingMode`, or `depositPercent` (returns `409 Conflict` if not in `DRAFT`).
- `POST /api/quotes/[id]/send` — Send quote via email (`channel: "email"`) or prepare WhatsApp send (`channel: "whatsapp"`), moving quote to `SENT`.

### 3.3 Orders & Jobs
- `PATCH /api/jobs/[id]` — Update status (`SCHEDULED`, `IN_PROGRESS`, `COMPLETE`) or `scheduledDate`. When transitioned to `COMPLETE`, creates a draft `BALANCE` `Invoice` (for `SPLIT` quotes, remaining balance after deposit) or `FULL` `Invoice` (`INV-XXX`) if none exists yet.

### 3.4 Invoices & Direct Billing
- `POST /api/invoices` — Create a standalone direct draft `Invoice` (`customerName`, `customerEmail`, `lineItems`, `discountPence`, `taxRateBps`, `deliveryFeePence`, `notes`, `dueDays`, optional `leadId`) without requiring a prior quote/job.
- `POST /api/invoices/[id]/send` — Generate Paystack/Stripe payment link (if enabled), send invoice email (`channel: "email"`) or mark WhatsApp send (`channel: "whatsapp"`), updating status to `SENT`.
- `POST /api/invoices/[id]/paid` — Manually mark an invoice `PAID` and schedule review request.
- `PATCH /api/invoices/[id]/currency` — Update invoice currency with optional FX conversion (`convertCurrency`).

### 3.5 Business Profile, Catalog & Banking
- `PATCH /api/business/profile` — Update business details, `slug`, `businessCategory`, `workLabel`, `defaultBillingMode`, `servicePresets`, bank details (AES-256-GCM encrypted), gateway keys, logo, and reminder delays.
- `POST /api/business/tutorial-dismiss` — Same-origin CSRF + session-protected endpoint persisting first-time onboarding walkthrough dismissal (`onboarding.tutorial_dismissed` in `ActivityLog`).
- `POST /api/business/payment-test` — Verify Paystack/Stripe API keys.
- `GET /api/banks/nigeria` — List Nigerian banks via Paystack.
- `POST /api/banks/resolve` — Resolve NUBAN account holder name.
- `POST /api/business/subaccount` — Create/update Paystack Subaccount for direct payouts.
- `GET /api/live/status` — Poll workspace badge counts & live fingerprint.
- `GET /api/notifications` / `POST /api/notifications` — Fetch non-dismissed formatted notifications + actionable reminder queue; mark all read or clear all persistently.
- `PATCH /api/notifications/[id]` / `DELETE /api/notifications/[id]` — Mark single notification read or permanently dismiss it (`notificationDismissed: true`).
- `POST /api/notifications/remind` — Send an immediate invoice payment reminder or quote follow-up via email or prepare WhatsApp link.
- `GET /api/notifications/push` / `POST /api/notifications/push` / `DELETE /api/notifications/push` — Inspect Web Push VAPID readiness and register/remove browser/device push subscriptions.
- `GET /api/feedback` / `POST /api/feedback` — Fetch tenant-scoped feedback reports or submit an in-app bug report / feature request / UX note / testimonial (`BUTTON` or mobile `SHAKE` trigger; rate-limited 10/hr; Same-Origin CSRF protected).
- `PATCH /api/admin/feedback/[id]` — Platform-admin-only, Same-Origin protected endpoint updating a `Feedback` record's status (`OPEN` | `REVIEWED` | `RESOLVED`).

---

## 4. Webhooks & Scheduled Crons

- `POST /api/webhooks/paystack` — Fail-closed `x-paystack-signature` HMAC-SHA512 check (`charge.success`).
- `POST /api/webhooks/stripe` — Fail-closed `stripe-signature` verification (`checkout.session.completed`).
- `POST /api/webhooks/resend` — Verified bounce webhook (`email.bounced`) setting `emailDeliveryStatus: "BOUNCED"`.
- `GET /api/cron/quote-followup` — Bearer `CRON_SECRET` protected stalled-quote reminder cron.
- `GET /api/cron/invoice-overdue` — Bearer `CRON_SECRET` protected past-due invoice transition cron.
- `GET /api/cron/review-reminder` — Bearer `CRON_SECRET` protected post-payment review reminder cron (`GET /api/health` for uptime checks).
- `GET / POST /api/cron/onboarding-nudge` — Bearer `CRON_SECRET` protected daily behaviour-based onboarding nudge cron (`0 10 * * *`), skipping stages the business already completed.
