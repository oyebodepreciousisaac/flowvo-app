# Settlevo — Repository Agent Instructions

This repository houses **Settlevo** (internally `flowvo`), an Order-to-Payment Operating System for solo entrepreneurs and small custom-order and service businesses.

## 1. Mandatory Operating Protocol

Every planning, design, implementation, debugging, security, or testing session in this repository (or any subdirectory, including `flowvo/`) **MUST** read and follow:

- `docs/SETTLEVO_ANTIGRAVITY_OPERATING_PROTOCOL.md`

Do not begin planning or modifying application code, schemas, migrations, or documentation until you have completed the mandatory preflight in Section 2 of that protocol.

## 2. Repository Layout & Application Root

- **Repository Root:** `.` — contains `AGENTS.md`, `README.md`, and `docs/`.
- **Application Root:** `flowvo/` — contains `package.json`, `next.config.ts`, `prisma/schema.prisma`, `vercel.json`, `vitest.config.ts`, `public/`, and `src/`.

Always run Node, npm, Prisma, Next.js, and Vitest commands from `flowvo/` (never from the repository root). Inspect `flowvo/package.json` for exact script names before running commands.

## 3. Existing Workspace Skills & Precedence

Local skills in `.agents/skills/` (`oyebode-builder` and `oyebode-product-brand-studio`) remain active for product strategy and brand/design system guidance. When applying them:

1. Follow `docs/SETTLEVO_ANTIGRAVITY_OPERATING_PROTOCOL.md` for engineering, verification, evidence classification (`VERIFIED` / `INFERENCE` / `ASSUMPTION` / `UNKNOWN`), and source-of-truth governance.
2. Verify all documentation claims against the actual code in `flowvo/src/` and `flowvo/prisma/schema.prisma`. Report discrepancies instead of assuming docs are current.
3. Keep product scope aligned with approved V1 decisions; do not pull deferred V2 capabilities into V1 or invent unconfirmed user details.

## 4. Non-Negotiable Safeguards

- **No fabrication:** Never invent routes, schema fields, API behavior, test results, or user validation.
- **No secret exposure:** Never print, copy, or commit values from `.env` files. Use `.env.example` for documented variable names.
- **Payment & tenant safety:** Enforce `businessId` scoping server-side, fail-closed webhook signature checks, and server-verified payment state transitions.
- **Verify before claiming done:** State exact commands run and observed outcomes, or explicitly report what could not be verified and why.

