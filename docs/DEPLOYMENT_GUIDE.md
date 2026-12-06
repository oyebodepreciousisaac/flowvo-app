# Settlevo — Production Deployment & Operations Guide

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
| `PLATFORM_ADMIN_EMAILS` | Optional | Comma-separated owner emails allowed to access `/admin` via workspace login | Fail-closed when empty/unset |
| `PLATFORM_ADMIN_USERNAME` | **Yes (for `/admin/login`)** | Standalone Platform Owner Console username | Case-insensitive match |
| `PLATFORM_ADMIN_PASSWORD_HASH` | **Yes (for `/admin/login`)** | Base64-encoded (or raw) bcrypt hash for standalone admin sign-in | `node -e "const b=require('bcryptjs'); b.hash('CHANGE_ME',12).then(h=>console.log(Buffer.from(h).toString('base64')))"` |
| `PLATFORM_ADMIN_SESSION_SECRET` | Recommended | 64-char hex HMAC secret signing `settlevo_admin_session` cookie | `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Optional | Public Web Push VAPID key for phone/desktop alerts | `npx web-push generate-vapid-keys` |
| `VAPID_PRIVATE_KEY` | Optional | Private Web Push VAPID key (never expose client-side) | `npx web-push generate-vapid-keys` |
| `VAPID_SUBJECT` | Optional | Contact mailto URI for Web Push VAPID headers | `mailto:support@settlevo.app` |
| `PRISMA_LOG_QUERIES` | Optional | Enable verbose SQL query logs in development (`"true"`) | Defaults off to reduce dev terminal noise |

---

## 4. Database Inspection & Platform Admin

- **Neon Cloud Console:** Open [console.neon.tech](https://console.neon.tech), choose your Settlevo project, and use **Tables** or **SQL Editor** to inspect live rows.
- **Local Prisma Studio:** Run `cd flowvo && npx prisma studio` to browse records visually at `http://localhost:5555`.
- **In-App Owner Console (`/admin` & `/admin/login`):** Set `PLATFORM_ADMIN_USERNAME`, `PLATFORM_ADMIN_PASSWORD_HASH` (base64-encoded bcrypt hash recommended so `$` is never expanded), and `PLATFORM_ADMIN_SESSION_SECRET` (plus optional `PLATFORM_ADMIN_EMAILS`) in `flowvo/.env.local` (local) and **Vercel → Project Settings → Environment Variables** (production, followed by a redeploy). Other tenant accounts remain strictly isolated and are redirected away from `/admin`.

---

## 5. Webhook & Cron Configuration

### Webhooks
- **Paystack:** `https://<your-domain>/api/webhooks/paystack` (signed via `x-paystack-signature`).
- **Stripe:** `https://<your-domain>/api/webhooks/stripe` (`checkout.session.completed`, signed via `stripe-signature`).
- **Resend:** `https://<your-domain>/api/webhooks/resend` (`email.bounced`).

### Scheduled Crons (`flowvo/vercel.json`)
- `/api/cron/quote-followup` (`0 7 * * *`)
- `/api/cron/invoice-overdue` (`0 8 * * *`)
- `/api/cron/review-reminder` (`0 9 * * *`)

Requests must pass `Authorization: Bearer <CRON_SECRET>`.
