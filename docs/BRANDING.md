# Settlevo — Locked Brand & Logo Specification

> **Status:** Locked Canonical Brand Specification (`Breakout Seal v1.1`)  
> **Primary Product:** Settlevo — Order-to-Payment Operating System (`flowvo/`)  
> **Official Brand Tagline:** `Keep Every Job and Payment on Track.`  
> **Target Audience:** Solo entrepreneurs and small custom-order, freelance, trade, and general service businesses  
> **Purpose:** Single source of truth for logo geometry, color tokens, background variants, typography, and export assets across product UI, PWA icons, customer documents, and marketing infographics. (See [SETTLEVO_DESIGN_SYSTEM.md](./marketing/SETTLEVO_DESIGN_SYSTEM.md) for campaign templates & infographic standards.)

---

## 1. Brand Mark Concept — "Breakout Seal"

Settlevo’s primary mark combines three visual ideas into one compact, recognizable emblem:

1. **The Rounded Seal (`rx="11"`):** Trustworthy, official, financial-grade enclosure suited to quotes, invoices, and verified payments.
2. **The Upper "S" Hook:** Clean monogram identity for **Settlevo**.
3. **The Escaping Settlement Checkmark:** Slices cleanly out of the top-right rim through a masked negative-space channel, representing **forward velocity from customer request to settled payment**.

---

## 2. Locked Geometry Specification (`48×48` Canonical Grid)

Do **not** alter coordinates, corner radius, stroke widths, or proportions when reproducing or exporting the mark.

| Element | SVG Primitive / Path | Stroke / Attributes |
| :--- | :--- | :--- |
| **ViewBox** | `0 0 48 48` | Square unit grid (`1:1`) |
| **Seal Body** | `<rect x="4" y="5" width="38" height="38" rx="11" />` | Masked by Breakout Channel |
| **Breakout Mask Channel** | `M37.2 17.3 L46 7.5` | `stroke="black"`, `stroke-width="8.2"`, `stroke-linecap="round"` |
| **Seal Inner Rim (Dark/Teal only)** | `<rect x="4.7" y="5.7" width="36.6" height="36.6" rx="10.3" />` | `stroke="#34D399"`, `stroke-opacity="0.45"`, `stroke-width="1.2"` (inset, omitted on Light/Mono) |
| **Upper "S" Hook** | `M29.5 13.5 H20 C16.8 13.5 14.5 15.5 14.5 18.1 C14.5 20.7 16.8 22.5 20 22.5 H23.5` | `stroke-width="4.1"`, `stroke-linecap="round"` |
| **Settlement Checkmark** | `M14.5 28 L21.5 34.7 L43.5 10.3` | `stroke-width="4.4"`, `stroke-linecap="round"`, `stroke-linejoin="round"` |

### Optical & Alignment Rules
- **Clear Space:** Minimum clear space around the icon equals **15% of the icon width** on all sides (especially on top-right where the checkmark tip sits at `(43.5, 10.3)`).
- **Minimum Sizes:**
  - Icon mark alone: `16px × 16px` (browser favicon / compact UI)
  - Full horizontal lockup (`Settlevo` + mark): `120px` width minimum

---

## 3. Locked Color Palette & Background Finishes

The geometry **never changes** across backgrounds. Only the **escaping checkmark tip** and **seal rim** adapt between Light/Bright surfaces and Dark/Brand Teal surfaces so contrast stays sharp everywhere.

### Core Brand Tokens

| Token Name | Hex / Value | Role |
| :--- | :--- | :--- |
| **Brand Teal (PWA / Splash)** | `#0D5C4E` | PWA `theme_color`, `background_color`, app-icon canvas |
| **Primary Emerald** | `#1E7A6A` | UI primary actions (`--color-primary` light mode), seal gradient start |
| **Deep Forest** | `#083830` | Seal gradient end (`100%`) |
| **Vibrant Mint** | `#34D399` | Checkmark gradient start (`0%`, inside seal) |
| **Luminous Mint** | `#A7F3D0` | Checkmark tip (`100%`) on **Dark / Brand Teal** backgrounds |
| **Crisp Emerald** | `#059669` | Checkmark tip (`100%`) on **White / Yellow / Light** backgrounds |
| **Dark Mode UI Primary** | `#22D3AA` | UI primary accent (`--color-primary` dark mode) |
| **Ink Dark (Wordmark / Mono)** | `#1A1D1A` / `#111827` | Light-mode wordmark (`#1A1D1A`) / 1-color dark stamp (`#111827`) |
| **Pure White** | `#FFFFFF` | Upper "S" hook, dark-mode wordmark, 1-color light stamp |

### Approved Variant Matrix

| Variant | Use On Backgrounds | Seal Gradient | Rim Stroke | S-Hook | Checkmark Gradient |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Dark Finish (`dark-bg`)** | Black (`#0A0A0A`), Dark UI (`#0F1117`), Brand Teal (`#0D5C4E`), Dark Green/Navy infographics | `#1E7A6A` → `#083830` | Inset `#34D399` @ `45%` | `#FFFFFF` | `#34D399` → `#A7F3D0` |
| **Light Finish (`light-bg`)** | White (`#FFFFFF`), Off-White (`#F7F8F7`), Yellow (`#FACC15`), Pastel/Light infographics | `#1E7A6A` → `#083830` | None (crisp edge) | `#FFFFFF` | `#34D399` → `#059669` |
| **Mono Dark (`mono-dark`)** | Black-and-white print, thermal receipts, single-ink light merch | `#111827` (solid) | None | Knockout (transparent) | `#111827` (with `8.2px` knockout halo) |
| **Mono Light (`mono-light`)** | Dark photo overlays, watermarks, single-ink dark/teal merch | `#FFFFFF` (solid) | None | Knockout (transparent) | `#FFFFFF` (with `8.2px` knockout halo) |

---

## 4. Typography & Horizontal Lockup

- **Primary Font Family:** `Inter` (`700` Bold for `"Settlevo"`, `500`–`600` for tagline)
- **Wordmark Styling:** `"Settlevo"`, `letter-spacing: -0.035em`, line-height `1`
- **Official Tagline:** `Keep Every Job and Payment on Track.` (sentence-case, clean tracking, replacing legacy `"Order-to-Payment OS"` / `"Lead-to-Cash"` subtitles in lockups)
- **Horizontal Lockup ViewBox:** `0 0 264 48` (mark in `0..48`, wordmark & tagline starting at `x=56`)
- **Wordmark Text Colors:**
  - Light / Yellow backgrounds: `#1A1D1A` (tagline `#4A5150`)
  - Black / Dark / Brand Teal backgrounds: `#FFFFFF` (tagline `#A7F3D0` at `90%` opacity or `#D1FAE5`)

---

## 5. Brand Guardrails (Do / Don't)

- **Do** use transparent PNGs or SVGs from `docs/brand-assets/` matched to your infographic background (`light-bg` on white/yellow, `dark-bg` on black/teal).
- **Do** keep the escaping top-right checkmark tip intact with clear breathing room.
- **Don't** put `#A7F3D0` (Dark Finish) on pure white or bright yellow—the escaping tip loses contrast.
- **Don't** stretch, rotate, add drop shadows to the 1-color Mono stamps, or recolor the seal to off-brand hues (purple/blue).
- **Don't** re-introduce the legacy 5-shard polygon SVG or the unused `#settlevo-bg-pattern` hex path.

---

## 6. Repository & Infographic Asset Map

### Application Implementation (`flowvo/`)
- React Component: `flowvo/src/components/brand/SettlevoLogo.tsx` (`SettlevoLogo`)
- Theme CSS Tokens: `flowvo/src/app/globals.css` (`--settlevo-chk-end`, `--settlevo-rim-color`, `--settlevo-rim-opacity`)
- Public Vector Assets: `flowvo/public/settlevo-icon.svg`, `flowvo/public/settlevo-logo.svg`
- PWA PNG Icons (rendered on `#0D5C4E`): `flowvo/public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`

### Infographic & Marketing Export Pack (`docs/brand-assets/`)
- **SVG (`docs/brand-assets/svg/`):**
  - `settlevo-mark-light-bg.svg`
  - `settlevo-mark-dark-bg.svg`
  - `settlevo-mark-mono-dark.svg`
  - `settlevo-mark-mono-light.svg`
  - `settlevo-lockup-light-bg.svg`
  - `settlevo-lockup-dark-bg.svg`
- **Transparent PNG (`docs/brand-assets/png/`):**
  - `settlevo-mark-light-bg-1024.png` (`1024×1024`, transparent)
  - `settlevo-mark-dark-bg-1024.png` (`1024×1024`, transparent)
  - `settlevo-mark-mono-dark-1024.png` (`1024×1024`, transparent)
  - `settlevo-mark-mono-light-1024.png` (`1024×1024`, transparent)
  - `settlevo-lockup-light-bg-1600x440.png` (`1600×440`, transparent)
  - `settlevo-lockup-dark-bg-1600x440.png` (`1600×440`, transparent)
- **Ready-to-Use JPG (`docs/brand-assets/jpg/`):**
  - `settlevo-mark-on-white-1024.jpg` (`1024×1024`)
  - `settlevo-mark-on-yellow-1024.jpg` (`1024×1024`)
  - `settlevo-mark-on-black-1024.jpg` (`1024×1024`)
  - `settlevo-mark-on-teal-1024.jpg` (`1024×1024`)
  - `settlevo-lockup-on-white-1600x900.jpg` (`1600×900`)
  - `settlevo-lockup-on-teal-1600x900.jpg` (`1600×900`)
- **Favicon (`ico`):**
  - `flowvo/src/app/favicon.ico` (`16×16`, `32×32`, `48×48` multi-resolution ICO)
  - `docs/brand-assets/ico/settlevo.ico` (`16×16`, `32×32`, `48×48` multi-resolution ICO)
