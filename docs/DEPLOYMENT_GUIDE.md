# Settlevo (Flowvo) — Production Deployment & Operations Guide

> **Recommended Stack:** Vercel (Root Directory: `flowvo`) + Neon Serverless PostgreSQL + Resend (Email) + Paystack & Stripe  

---

## 1. Prerequisites

Ensure active accounts / credentials for:
1. **GitHub** (repository hosting).
2. **Vercel** (Next.js Edge/Serverless hosting).
3. **Neon** (`neon.tech` PostgreSQL database with pooled & direct connection strings).
4. **Resend** (`resend.com` transactional email API).
5. **Paystack** and/or **Stripe** (gateway API keys for online payments & webhooks).

---

## 2. Step-by-Step Deployment

### Step 1: Database Setup (Neon PostgreSQL)
1. Create a Neon project and capture both `DATABASE_URL` (pooled) and `DIRECT_URL` (direct non-pooled for schema commands).
2. From `flowvo/`, apply schema / migrations:
   ```bash
   cd flowvo
   npx prisma db push
   ```
   *(Or `npx prisma migrate deploy` when deploying migration files.)*

### Step 2: Deploy to Vercel
1. Import the repository in Vercel.
2. Set **Root Directory** to `flowvo`.
3. Configure the environment variables listed below (exact names match `flowvo/.env.example` and application code).
4. Deploy.

---

## 3. Environment Variables Reference

| Variable | Required | Purpose | Format / Notes |
| :--- | :--- | :--- | :--- |
| `DATABASE_URL` | **Yes** | PostgreSQL connection URL (pooled in production) | `postgresql://user:pass@host/db?sslmode=require` |
| `DIRECT_URL` | **Yes (Neon)** | Direct non-pooled Postgres URL for Prisma CLI | `postgresql://user:pass@direct-host/db?sslmode=require` |
| `NEXTAUTH_URL` | Recommended | Canonical base URL for email links & callbacks | `https://yourdomain.com` |
| `FIELD_ENCRYPTION_KEY` | **Yes** | 64-char hex key for AES-256-GCM encryption at rest | `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `CRON_SECRET` | **Yes** | Secret bearer token protecting `/api/cron/*` routes | 32–64 char random hex string |
| `RESEND_API_KEY` | Recommended | Resend transactional email API key | `re_...` |
| `EMAIL_FROM` | Recommended | Verified sender email address | `noreply@yourdomain.com` |
| `PAYSTACK_SECRET_KEY` | Optional | Platform Paystack secret key | `sk_live_...` |
| `PAYSTACK_PUBLIC_KEY` | Optional | Platform Paystack public key | `pk_live_...` |
| `STRIPE_SECRET_KEY` | Optional | Platform Stripe secret key | `sk_live_...` |
| `STRIPE_WEBHOOK_SECRET` | Optional | Stripe webhook signing secret | `whsec_...` |
| `RESEND_WEBHOOK_SECRET` | Optional | Secret for `/api/webhooks/resend` verification | Configured in Resend webhook dashboard |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Optional | Cloudflare Turnstile site key for enquiry anti-bot | `0x...` |
| `TURNSTILE_SECRET_KEY` | Optional | Cloudflare Turnstile server verification secret | `0x...` |

---

## 4. Webhook & Cron Configuration

### Webhooks
- **Paystack:** `https://<your-domain>/api/webhooks/paystack` (signed via `x-paystack-signature`).
- **Stripe:** `https://<your-domain>/api/webhooks/stripe` (`checkout.session.completed`, signed via `stripe-signature`).
- **Resend:** `https://<your-domain>/api/webhooks/resend` (`email.bounced`).

### Scheduled Crons (`flowvo/vercel.json`)
- `/api/cron/quote-followup` (`0 9 * * *`)
- `/api/cron/invoice-overdue` (`0 8 * * *`)
- `/api/cron/review-reminder` (`0 10 * * *`)

Requests must pass `Authorization: Bearer <CRON_SECRET>`.
