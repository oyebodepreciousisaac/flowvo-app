# Settlevo — Privacy, Personal Data Inventory & Retention Map

> **Assessment Date:** December 4, 2026  
> **Regulatory Reference Evaluated:** **Nigeria Data Protection Act (NDPA) 2023** & **NDPC General Application and Implementation Directive (GAID, effective September 2025)**  
> **Legal Disclaimer:** This document maps technical data processing from actual code (`prisma/schema.prisma`, `src/app/api/**`). Technical observations do **not** constitute legal compliance certification or legal advice; engage qualified privacy counsel to verify lawful bases, Data Protection Officer (DPO) obligations, DCPMI classification, and Privacy Notice wording.

---

## 1. Personal Data Inventory & Subprocessors (Verified)

| Data Subject | Data Categories Collected (`schema.prisma`) | Collection Point | Primary Subprocessors | Retention & Deletion Status Today |
| :--- | :--- | :--- | :--- | :--- |
| **Business Owner / Staff** | Name, email, password hash, business phone, address, bank account name/NUBAN/code, Paystack/Stripe keys, Push endpoint/keys, `logoUrl` | `/register`, `/settings`, `/api/notifications/push` | Vercel (App), Neon PostgreSQL (DB), Paystack (`api.paystack.co`), Stripe (`api.stripe.com`), Resend (`api.resend.com`) | **No self-serve account/workspace deletion UI or automated retention purge**; DB cascade deletes exist on `Business` deletion |
| **End Customers (Buyers)** | Name, email, phone, requested service/order description, itemized prices, payment status/refs, receipt proof images (`ActivityLog`), review unsubscribe state | `/enquiry/[slug]`, `/leads`, `/q/[quoteToken]`, `/invoices/view/[id]` | Vercel, Neon PostgreSQL, Resend (emails), Paystack/Stripe (checkout), Cloudflare Turnstile (enquiry bot check) | Indefinite retention; `/unsubscribe/[token]` opts out of review reminders, **no** self-serve DSAR export/erasure workflow implemented |
| **Platform Owner** | `PLATFORM_ADMIN_EMAILS` / `PLATFORM_ADMIN_USERNAME`, signed session token, login IP in stderr warning logs | `/admin/login` | Vercel | Admin cookie expires in 8 hours; runtime logs governed by Vercel retention |

---

## 2. Verified Technical Privacy Controls vs Legal/Product Gaps

| Area | Implemented Control | Confirmed Technical or Governance Gap |
| :--- | :--- | :--- |
| **Marketing / Review Opt-Out** | Tokenized `/unsubscribe/[unsubscribeToken]` persists `unsubscribedAt` and blocks future review emails (`slice6.test.ts` verified) | Currently mutates DB on `GET` (`SET-SEC-016`) instead of explicit `POST` confirmation; pre-fetched scanner hits can inadvertently mutate state |
| **Data Minimization** | Payment card numbers/CVVs are **never** stored by Settlevo (delegated to hosted Paystack/Stripe pages) `[VERIFIED]` | `ActivityLog.detail` embeds raw customer emails/phones and up to 2.8MB base64 receipt images (`SET-SEC-018`) |
| **Access Limitation & Link Exposure** | Tenant routes require `settlevo_session` + `businessId` scoping `[VERIFIED]` | Public `/invoices/view/[id]` & `/invoices/[id]/print` expose buyer PII + business bank info via internal CUID alone (`SET-SEC-002`) |
| **Privacy Notice & Consent** | `[UNKNOWN / GAP]` No dedicated `/privacy` or `/terms` legal policy routes found in `flowvo/src/app/` | Must be drafted & reviewed with legal counsel before public launch; clearly disclose cross-border processors (Vercel/Neon/Stripe/Resend/Turnstile) |
| **Data Subject Rights (Access / Correction / Deletion)** | Owners can edit business details in `/settings` | No automated customer or business data export (JSON/CSV full DSAR bundle) or self-serve deletion/retention TTL purge (`Session` expired rows, `PasswordResetToken`, old `ActivityLog`) |
| **Breach Notification (72h Rule)** | Incident playbooks drafted in `INCIDENT_RESPONSE_AND_RECOVERY_PLAYBOOKS.md` | Requires designated owner/DPO notification process and external email alerting for security alerts (`DET-01..09`) |
