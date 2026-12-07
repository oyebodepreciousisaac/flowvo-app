# Settlevo — Scalable Marketing & Infographic Design System

> **Brand Name:** Settlevo  
> **Official Brand Tagline:** `Keep Every Job and Payment on Track.`  
> **Target Audience (Grounded in Verified Product Scope):** Solo entrepreneurs and small service or custom-order businesses—specifically:  
> 1. **Handmade & Custom Orders** (crocheters, tailors, bakers, wig makers, craft studios)  
> 2. **Freelancers & Creatives** (designers, web developers, photographers, consultants)  
> 3. **Trades & Field Services** (solar/inverter technicians, electricians, plumbers, AC engineers)  
> 4. **General Service Businesses** (tutors, coaches, event vendors, solo service brands)  
> **Canonical Brand Spec:** [BRANDING.md](../BRANDING.md)

---

## 1. Brand Audit Findings & Resolution (Baseline)

An audit of existing Settlevo brand files (`flowvo/public/settlevo-logo.svg`, `flowvo/src/components/brand/SettlevoLogo.tsx`, `docs/brand-assets/svg/settlevo-lockup-*.svg`, `docs/BRANDING.md`) established:

1. **Logo Mark Preserved:** The **Breakout Seal** (`48×48` rounded emerald enclosure `#1E7A6A → #083830`, white upper `"S"` hook, masked escaping settlement checkmark) is locked and preserved untouched across every asset.
2. **Tagline Gap Identified & Resolved:** Prior lockup SVGs/PNGs/JPGs carried `"ORDER-TO-PAYMENT OS"`, and `SettlevoLogo.tsx` used `"Lead-to-Cash Automation"` / `"Lead-to-Cash"` when `showSubtitle` was enabled. All lockups and docs now carry the official tagline **`Keep Every Job and Payment on Track.`** cleanly on an expanded `264×48` horizontal lockup grid.
3. **Missing Standards Added Here:** Prior docs lacked channel dimensions, campaign visual modes, typography scales, product-truth copy guardrails, and a scalable source-to-export batch pipeline.

---

## 2. Visual Language & Three Approved Canvas Worlds

Every marketing graphic draws strictly from Settlevo's verified product tokens (`flowvo/src/app/globals.css` + `docs/BRANDING.md`):

| Canvas World | Background | Surface Cards | Primary Accent | Body Text | Best Used For |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **A. Crisp Paper (Light)** | `#F7F8F7` | `#FFFFFF` (border `#D8DCDB`) | `#1E7A6A` (Deep Emerald) | `#1A1D1A` / `#4A5150` | Educational workflows, Before/After comparisons, LinkedIn carousels, customer-facing printables |
| **B. Deep Emerald Authority** | `#083830` → `#0D5C4E` | `#0E4D42` / `#FFFFFF` | `#34D399` / `#A7F3D0` (Mint) | `#FFFFFF` / `#D1FAE5` | Hero brand announcements, bold social posters, WhatsApp Status banners |
| **C. Dark Slate Studio** | `#0F1117` | `#1A1D27` (border `#2E3347`) | `#22D3AA` (Luminous Teal) | `#F0F2F8` / `#9AA3C2` | Payment rails & feature deep dives, fintech/modern SaaS product spotlights |

### Semantic Status Chips (Exact Product Match)
Whenever an infographic displays job, quote, or invoice status, use Settlevo's actual 6-tier status palette:
- **New / Capture:** `#DBEAFE` bg · `#1D4ED8` text
- **Quoted / Sent:** `#EDE9FE` bg · `#6D28D9` text
- **In Progress / Pending:** `#FEF3C7` bg · `#B45309` text
- **Paid / Complete / Won:** `#D1FAE5` bg · `#065F46` text
- **Overdue / Alert:** `#FEE2E2` bg · `#DC2626` text

### Mark Variant Rule (Strict)
- Place **Light Finish (`settlevo-mark-light-bg`)** on White (`#FFFFFF`), Crisp Paper (`#F7F8F7`), and Yellow (`#FACC15`).
- Place **Dark Finish (`settlevo-mark-dark-bg`)** on Deep Emerald (`#0D5C4E`), Dark Slate (`#0F1117`), and Black (`#0A0A0A`).

---

## 3. Channel Aspect Ratios & Safe Zones

| Channel / Format | Export Resolution | Aspect Ratio | Minimum Safe Padding | Preferred File Format |
| :--- | :--- | :--- | :--- | :--- |
| **Instagram / LinkedIn / WhatsApp Square** | `1080 × 1080` | `1:1` | `72px` outer margin | PNG (graphics) / JPG (photo-led) |
| **Instagram / LinkedIn Portrait Feed** | `1080 × 1350` | `4:5` | `72px` sides, `80px` top/bottom | PNG |
| **WhatsApp Status / IG & TikTok Story** | `1080 × 1920` | `9:16` | `84px` sides, `180px` top & `220px` bottom safe zone | PNG |
| **LinkedIn / Web / Deck Widescreen** | `1600 × 900` | `16:9` | `88px` outer margin | JPG / PNG |

---

## 4. Typography & Mobile Readability Rules

- **Font Family:** `Inter` (`Segoe UI` / `system-ui` fallback), `-0.03em` tracking on display headlines.
- **Mobile Legibility Floor (at `1080px` width):**
  - Display Headline: `56px–76px` (`700–800` weight, line-height `1.06–1.12`)
  - Section Title / Card Title: `28px–36px` (`700` weight)
  - Body / Bullet Copy: `22px–28px` (`400–500` weight) — **never below `18px`** on social exports
  - Micro UI Pill / Tag: `16px–20px` (`600–700` weight)
- **One Message Per Graphic:** Every piece communicates **one clear takeaway** with a clean visual anchor (UI card, workflow path, split comparison, or human studio scene) and a single CTA.

---

## 5. Product-Truth Copy Rules

Only state capabilities verified in the Settlevo repository (`flowvo/src/` & `docs/`):
- **Verified Capabilities:** Public customer enquiry link (`/enquiry/[businessSlug]`), quick manual request logging for WhatsApp/IG/walk-ins, reusable service & item catalog presets, itemized quotes with optional discount/tax/delivery/turnaround notes, per-quote payment timing (`ON_ACCEPT`, `SPLIT` deposit + balance, `ON_COMPLETE`), customer quote acceptance portal, direct invoicing, direct bank transfers with receipt proof upload, online checkout via Paystack & Stripe, printable PDF invoices/receipts, automated quote follow-ups & Google review reminders, mobile-first installable PWA.
- **Strictly Prohibited:** Fake customer counts, invented ROI percentages, fabricated testimonials, unverified currency/bank claims, or generic "AI magic" hype.

---

## 6. Scalable Production Pipeline & Folder Structure

All marketing graphics are produced from editable HTML/SVG artboard sources and rendered via headless browser capture (`2×` sharpness / native pixel resolution) into organized campaign folders:

```text
docs/marketing/
├── SETTLEVO_DESIGN_SYSTEM.md          # This creative & production standard
├── sources/                           # Editable HTML/SVG artboard source files (reusable!)
│   ├── 01-hero-keep-every-job-on-track.html
│   ├── 02-chaos-vs-settlevo.html
│   ├── 03-five-step-workflow.html
│   ├── 04-flexible-payment-options.html
│   ├── 05-who-uses-settlevo.html
│   ├── 06-whatsapp-status-story.html
│   ├── 07-linkedin-promo-banner.html
│   └── 08-built-for-solo-business.html
└── exports/                           # Ready-to-publish PNG & JPG files by campaign
    ├── 01-brand-awareness/
    ├── 02-problem-solution/
    ├── 03-product-workflow/
    ├── 04-use-cases-audiences/
    ├── 05-whatsapp-and-stories/
    ├── 06-product-videos/
    └── 07-instagram-carousels/
└── campaign-35-days/                  # Structured 35-day daily copy & asset folder (LinkedIn, IG, TikTok, FB, WA)
```

To scale future batches: duplicate or author a new artboard in `docs/marketing/sources/` using the shared tokens (`#1E7A6A`, `#0D5C4E`, `#083830`, `#34D399`, `#F7F8F7`, `#0F1117`), and render to `docs/marketing/exports/<campaign>/` as PNG (`1080×1080`, `1080×1350`, `1080×1920`) or JPG (`1600×900`, photo cards).
