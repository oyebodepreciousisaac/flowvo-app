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


---

## Zero-Disturbance Updates, Branching & Launch Isolation

To ship improvements while waitlist and early-access businesses are actively using Settlevo without causing localhost database pollution, broken chunks, or interrupted sessions:

### 1. Branch & Database Isolation

| Environment | Git Branch | Database Target | Payment Keys |
| :--- | :--- | :--- | :--- |
| **Localhost (`flowvo/.env.local`)** | Feature / `dev` branches | Neon `dev` branch OR local Docker Postgres (`flowvo/docker-compose.yml`) | Paystack Test (`pk_test_...` / `sk_test_...`) |
| **Vercel Preview** | Pull requests / non-`main` branches | Neon `dev` or ephemeral PR branch (`DATABASE_URL` / `DIRECT_URL` scoped to Preview) | Paystack Test |
| **Vercel Production** | `main` (protected) | Neon `main` (production) | Paystack Live (`pk_live_...` / `sk_live_...`) |

- Never point `flowvo/.env` or `flowvo/.env.local` to the production Neon endpoint (`ep-twilight-dew-...`). If using local Docker Postgres, run `docker compose up -d` from `flowvo/` and `npx prisma db push`.
- Note on Paystack modes: subaccount codes (`ACCT_...`) created in Paystack Test mode do not exist in Paystack Live mode. In live mode, `POST /api/business/subaccount` automatically detects invalid test subaccounts and provisions a fresh live subaccount when a business saves or updates their Nigerian bank details.

### 2. Zero-Downtime Schema Migrations (Additive-Only Rule)

Because old and new serverless builds may overlap briefly during a Vercel rollout:

1. **Always deploy additive schema changes first** (new nullable columns, columns with defaults, new tables, new indexes) via `npx prisma migrate deploy` or `prisma db push` before code that depends on them.
2. **Never rename or drop live columns/tables in the same release** that removes code reading them. Wait until the previous build is no longer serving traffic before cleaning up deprecated fields.

### 3. Seamless Client Rollouts (PWA & Chunk-Skew Protection)

- `flowvo/public/sw.js` activates updates automatically (`skipWaiting()` + `clients.claim()`) and bumps its cache key per release (e.g. `settlevo-cache-v10`) while cleaning stale caches on activate.
- `flowvo/src/app/error.tsx` includes a one-shot client recovery path (`ChunkLoadError` / stale Server Action skew) so users caught mid-deploy refresh cleanly into the new bundle instead of getting stuck on an error screen.
- `/api/health` exposes non-secret `dbLocation` (`local` | `remote` | `unconfigured`), `environment`, and `paystackMode` (`live` | `test` | `unknown` | `unconfigured`) diagnostics for rapid launch verification.

### 4. Production Pre-Launch Verification Checklist (Vercel)

1. Confirm `DATABASE_URL` and `DIRECT_URL` on Vercel **Production** point to the Neon `main` branch, while **Preview** points to a non-production Neon branch.
2. Set `PAYSTACK_PUBLIC_KEY` (`pk_live_...`) and `PAYSTACK_SECRET_KEY` (`sk_live_...`) in Vercel Production, and verify the live Paystack dashboard webhook points to `https://<your-production-domain>/api/webhooks/paystack`.
3. Set `EMAIL_FROM` to `"Settlevo <noreply@your-verified-domain>"` (do not use legacy `"Flowvo <onboarding@resend.dev>"`).
4. Verify `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, `FIELD_ENCRYPTION_KEY`, `CRON_SECRET`, `RESEND_API_KEY`, and platform owner access vars (`PLATFORM_ADMIN_USERNAME`, `PLATFORM_ADMIN_PASSWORD_HASH`, `PLATFORM_ADMIN_SESSION_SECRET`, and `PLATFORM_ADMIN_EMAILS`) in Vercel Production.
