# Settlevo — Database Schema & Data Dictionary

> **ORM:** Prisma v5 (`flowvo/prisma/schema.prisma`)  
> **Database Engine:** PostgreSQL (Neon Serverless with `url` pooled + `directUrl`)  
> **Tenant Isolation Model:** Row-Level Logical Separation (`businessId` Foreign Key Scoping)

---

## 1. Entity-Relationship Overview

```
+--------------------+        1:N        +--------------------+
|      Business      | ----------------- |        User        |
+--------------------+                   +--------------------+
          |                                        | 1:N
          | 1:N                                    v
          |                              +--------------------+
          |                              |      Session       |
          |                              +--------------------+
          +--------------------+--------------------+--------------------+
          |                    |                    |                    |
          v                    v                    v                    v
+--------------------+  +--------------------+  +--------------------+  +--------------------+
|        Lead        |  |       Quote        |  |        Job         |  |      Invoice       |
+--------------------+  +--------------------+  +--------------------+  +--------------------+
                                                                                  |
                                                                                  | 1:N
                                                                                  v
                                                                        +--------------------+
                                                                        |   ReviewRequest    |
                                                                        +--------------------+
```

All entities above also link into `ActivityLog` (`businessId` scoped, optional FKs to `leadId`, `quoteId`, `jobId`, `invoiceId`) for end-to-end event history.

---

## 2. Core Tables & Schemas

### 2.1 `Business`
Top-level multi-tenant workspace for a custom-order maker, freelancer, tradesperson, or service business.

| Field | Type | Modifiers / Default | Description |
| :--- | :--- | :--- | :--- |
| `id` | String | `@id @default(cuid())` | Primary key |
| `name` | String | | Business display name |
| `slug` | String | `@unique` | URL slug for public enquiry form (`/enquiry/[slug]`) |
| `email` | String | | Business contact & reply-to email |
| `phone` | String? | | Customer-facing phone / WhatsApp number |
| `address` | String? | | Business physical / studio address |
| `country` | String | `@default("GB")` | ISO country code (`NG`, `GB`, `US`, `GH`, etc.) |
| `currency` | String | `@default("GBP")` | Default operating currency (`NGN`, `GBP`, `USD`, `EUR`, etc.) |
| `paymentGateway` | String | `@default("MANUAL")` | `"MANUAL"` \| `"PAYSTACK"` \| `"STRIPE"` |
| `paystackPublicKey` | String? | | Optional BYOK Paystack public key |
| `paystackSecretKey` | String? | | Optional BYOK Paystack secret (AES-256-GCM encrypted) |
| `paystackSubaccountCode` | String? | | Linked Paystack subaccount ID (`ACCT_xxxx`) |
| `bankName` | String? | | Direct transfer bank name |
| `bankCode` | String? | | Bank code (e.g. CBN 3-digit code `"058"`) |
| `bankAccountNumber` | String? | | Settlement account number / NUBAN |
| `bankAccountName` | String? | | Resolved account holder name |
| `stripePublishableKey` | String? | | Optional BYOK Stripe publishable key |
| `stripeSecretKey` | String? | | Optional BYOK Stripe secret (AES-256-GCM encrypted) |
| `paymentsEnabled` | Boolean | `@default(false)` | Enables gateway payment link generation |
| `googleReviewUrl` | String? | | Public Google Business review URL |
| `paymentDetails` | String? | | Encrypted JSON stringified bank details & transfer notes |
| `logoUrl` | String? | | Business logo URL or optimized base64 data URI |
| `notificationPhone` | String? | | Owner WhatsApp number for customer proof alerts |
| `pushSubscriptions` | String? | | JSON array of Web Push subscriptions |
| `quoteFollowUpDelayDays` | Int | `@default(3)` | Days before stalled-quote follow-up reminder |
| `reviewReminderDelayDays` | Int | `@default(4)` | Days before post-payment review reminder |
| `businessCategory` | String | `@default("GENERAL")` | `"GENERAL"` \| `"CUSTOM_ORDERS"` \| `"FREELANCE"` \| `"TRADES"` |
| `workLabel` | String | `@default("Orders & Jobs")` | Customizable nav/work label (`"Orders"`, `"Projects"`, `"Jobs"`) |
| `defaultBillingMode` | String | `@default("ON_COMPLETE")` | `"ON_ACCEPT"` \| `"ON_COMPLETE"` \| `"SPLIT"` |
| `defaultDepositPercent` | Int? | | Optional default upfront deposit % (`1`–`99`) when `"SPLIT"` is selected |
| `servicePresets` | String? | | JSON array of reusable `{ id, label, description, unitPricePence }` presets |
| `acquisitionSource` | String? | | Optional signup attribution channel (`"Instagram"`, `"LinkedIn"`, `"Referral"`, etc.) |
| `onboardingStepSent` | Int | `@default(0)` | Highest behaviour-based onboarding nudge stage sent (`0`..`3`) |
| `lastOnboardingEmailAt` | DateTime? | | Timestamp of last onboarding email sent (enforces 20h cooldown) |
| `adminNotes` | String? | | Internal platform owner triage / support notes |
| `createdAt` / `updatedAt` | DateTime | `@default(now())` / `@updatedAt` | Timestamps |

### 2.2 `User`, `Session`, `PasswordResetToken`
- `User`: `id`, `email` (`@unique`), `passwordHash` (`bcrypt` 12 rounds), `name?`, `businessId` (`onDelete: Cascade`).
- `Session`: `id`, `sessionToken` (`@unique`), `userId` (`onDelete: Cascade`), `expires`.
- `PasswordResetToken`: `id`, `token` (`@unique`), `email`, `expires`.

### 2.3 `Lead`
Customer enquiries from `/enquiry/[businessSlug]` or logged manually via `POST /api/leads`.

- Fields: `id`, `businessId`, `customerName`, `phone`, `email`, `serviceType`, `description`, `source?`, `status` (`NEW` | `CONTACTED` | `QUOTED` | `WON` | `LOST`), `createdAt`, `updatedAt`.

### 2.4 `Quote`
Itemized proposals with tokenized public acceptance portals (`/q/[quoteToken]`).

- Fields: `id`, `leadId`, `businessId`, `quoteToken` (`@unique`), `lineItems` (JSON stringified array), `subtotal` (minor currency units), `discountPence` (`@default(0)`), `taxRateBps` (`@default(0)`, basis points e.g. `750` = `7.5%`), `taxPence` (`@default(0)`), `deliveryFeePence` (`@default(0)`), `total` (minor currency units), `currency` (`@default("GBP")`), `notes?`, `billingMode` (`@default("ON_COMPLETE")`: `"ON_ACCEPT"` \| `"ON_COMPLETE"` \| `"SPLIT"`), `depositPercent` (`@default(100)`), `status` (`DRAFT` | `SENT` | `ACCEPTED` | `DECLINED`), `sentAt?`, `followUpSentAt?`, `acceptedAt?`, `declinedAt?`.

### 2.5 `Job`
Active order/project/job created when a quote is accepted.

- Fields: `id`, `quoteId?`, `leadId?`, `businessId`, `customerName`, `customerEmail`, `customerPhone`, `description`, `lineItems?` (JSON stringified), `amount`, `currency`, `scheduledDate?`, `status` (`SCHEDULED` | `IN_PROGRESS` | `COMPLETE`), `completedAt?`.

### 2.6 `Invoice`
Invoices auto-created on acceptance (`ON_ACCEPT` -> `FULL`, `SPLIT` -> `DEPOSIT`), auto-drafted on job completion (`ON_COMPLETE` -> `FULL`, `SPLIT` -> `BALANCE`), or created directly via `POST /api/invoices`.

- Fields: `id`, `jobId?`, `quoteId?`, `leadId?`, `businessId`, `customerName`, `customerEmail`, `invoiceNumber` (`INV-001` etc.), `invoiceToken?` (`@unique`, 256-bit capability token for customer view/print portals), `lineItems` (JSON stringified), `subtotal`, `discountPence`, `taxRateBps`, `taxPence`, `deliveryFeePence`, `total`, `currency`, `paymentPhase` (`@default("FULL")`: `"FULL"` \| `"DEPOSIT"` \| `"BALANCE"`), `notes?`, `paymentLinkUrl?`, `paymentReference?` (`@unique`), `gatewayPaymentId?`, `status` (`DRAFT` | `SENT` | `PAID` | `OVERDUE`), `sentAt?`, `paidAt?`, `dueDate`, `emailDeliveryStatus` (`PENDING` | `DELIVERED` | `BOUNCED`).

### 2.7 `ReviewRequest`, `ActivityLog` & `Feedback`
- `ReviewRequest`: `id`, `invoiceId`, `jobId?`, `businessId`, `customerName`, `customerEmail`, `status` (`PENDING` | `SENT` | `REMINDER_SENT`), `sentAt?`, `reminderSentAt?`, `unsubscribeToken` (`@unique`), `unsubscribedAt?`.
- `ActivityLog`: `id`, `businessId`, `leadId?`, `jobId?`, `quoteId?`, `invoiceId?`, `entityType`, `entityId`, `eventType`, `status`, `detail?`, `notificationRead` (`@default(false)`), `notificationDismissed` (`@default(false)`), `occurredAt`.
- `Feedback`: `id`, `businessId`, `userId`, `category` (`BUG` | `FEATURE` | `UX` | `GENERAL` | `TESTIMONIAL`), `title`, `message`, `triggerSource` (`@default("BUTTON")`: `"BUTTON"` | `"SHAKE"`), `pagePath?`, `deviceInfo?`, `status` (`@default("OPEN")`: `"OPEN"` | `"REVIEWED"` | `"RESOLVED"`), `adminNotes?`, `resolvedAt?`, `createdAt`, `updatedAt`.

---

## 3. Database Indexes

- `Lead`: `@@index([businessId, status])`
- `Quote`: `@@index([businessId, status, sentAt])`
- `Job`: `@@index([businessId, status, scheduledDate])`
- `Invoice`: `@@index([businessId, status, dueDate])` and `@@index([paymentReference])`
- `ReviewRequest`: `@@index([businessId, status, sentAt])`
- `ActivityLog`: `@@index([businessId, occurredAt])` and `@@index([businessId, notificationDismissed, occurredAt])`
- `Feedback`: `@@index([businessId, createdAt])`, `@@index([status, createdAt])`, and `@@index([category, createdAt])`
