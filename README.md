# Settlevo

> **Order-to-Payment Operating System for solo entrepreneurs and small custom-order & service businesses.**  
> Built with Next.js 16 (App Router), React 19, TypeScript, Prisma ORM, PostgreSQL (Neon), Tailwind CSS, Paystack, Stripe, and Resend.

---

## Overview

Settlevo helps solo business owners — across **Handmade & Custom Orders** (crocheters, fashion tailors, bakers, wig makers), **Freelancers & Creatives**, **Trades & Field Services**, and **General Services** — manage the full commercial flow without drowning in scattered chats or spreadsheets:

```text
Request Capture (Public Link or Manual Entry)
  ──► Catalog-Assisted Quote (Discount / Tax / Delivery / Per-Quote Billing Timing)
  ──► Customer Acceptance Portal (/q/[quoteToken])
  ──► Orders & Work Tracking (Customizable Work Label)
  ──► Direct or Auto-Generated Invoice + Bank Transfer / Paystack / Stripe Checkout
  ──► Review Follow-Up
```

---

## Key Features

- **Adaptive Business Categories (`CUSTOM_ORDERS`, `FREELANCE`, `TRADES`, `GENERAL`):** Configures default work navigation label (`Orders`, `Projects`, `Jobs`, `Orders & Jobs`), billing timing (`ON_ACCEPT` vs `ON_COMPLETE`), enquiry placeholders, and reusable catalog presets.
- **Fast Capture & Manual Entry:** Branded public enquiry portal (`/enquiry/[businessSlug]`) plus 1-click `+ New Request` manual customer logging (`POST /api/leads`) for WhatsApp, Instagram DM, phone, or walk-in clients.
- **Flexible Quotations & Draft Editing:** Build itemized quotes from your saved **Service & Item Catalog** with optional discount, VAT/tax %, delivery fee, turnaround notes, multi-currency selection, and per-quote billing timing. Edit `DRAFT` quotes before sending (`/quotes/[id]/edit`).
- **Direct Invoicing:** Bill agreed work or orders immediately without requiring a prior quote (`/invoices/new`).
- **Bank Transfers & Online Payments:** Accept direct bank transfers (with Nigerian NUBAN resolution & customer receipt proof upload) alongside Paystack Subaccounts and Stripe hosted checkouts.
- **Mobile-First PWA:** Installable Android WebAPK & mobile PWA with bottom-tab workspace navigation, money-first dashboard, 3-step launch checklist, clean action menus, and compartmentalized accordion Settings.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Framework** | Next.js 16 (App Router, Server Components, Route Handlers) |
| **UI & Styling** | React 19, Tailwind CSS v4, Lucide React |
| **Language** | TypeScript 5 |
| **Database & ORM** | PostgreSQL (Neon Serverless) & Prisma ORM 5 |
| **Payments** | Paystack & Stripe |
| **Email** | Resend (`nodemailer` fallback in simulation/SMTP) |
| **Testing** | Vitest (`17 test files, 125 passing tests`) |

---

## Quickstart & Local Development

All application commands run from `flowvo/`:

```bash
cd flowvo
npm install
cp .env.example .env.local
npx prisma generate
npx prisma db push
npm run dev
```

Open `http://localhost:3000`.

### Verification Commands

```bash
cd flowvo
npm test        # Run all 17 Vitest suites (125 tests)
npm run build   # TypeScript + production Next.js build
npm run lint    # ESLint checks
```

---

## Engineering Documentation

- [Operating Protocol](docs/SETTLEVO_ANTIGRAVITY_OPERATING_PROTOCOL.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [API Reference](docs/API_REFERENCE.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [Security Architecture](docs/SECURITY_AUDIT.md)
- [Production Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
- [Testing Strategy & QA Matrix](docs/TESTING_STRATEGY.md)
- [Product Case Study](docs/CASE_STUDY.md)
- [Brand & Logo Specification](docs/BRANDING.md)
