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

## 5. Ongoing Security Engineering Programme (Persistent Rules)

All future sessions touching routes, authentication, permissions, payments, webhooks, uploads, cryptography, dependencies, or infrastructure **MUST**:

1. Read `docs/SECURITY_AUDIT.md` and relevant records in `docs/security/` (`VULNERABILITY_REGISTER.md`, `SECURITY_ARCHITECTURE_AND_THREAT_MODEL.md`, `ASVS_CONTROL_MATRIX.md`, `SECURE_RELEASE_CHECKLIST.md`) alongside `docs/SETTLEVO_FULL_SECURITY_ASSESSMENT_PROMPT.md`.
2. Assess security impact during planning before writing code; never rely solely on UI visibility, middleware paths, or unguessable internal CUIDs as authorization controls.
3. Enforce server-side authentication, exact `businessId` tenant isolation, Zod schema validation, strict state-transition guards, SSRF/URL validation, and HTML output escaping across every protected or customer-facing path.
4. Preserve payment integrity: verify webhook signatures fail-closed *before* DB lookups/parsing, execute settlement transitions atomically (`PAID` idempotency lock), and confirm return-URL redirects strictly via server-side gateway verification.
5. Add failing-then-passing security regression tests for every security-sensitive change or remediation, review dependencies (`npm audit --omit=dev`), and keep `docs/security/` registers and threat models synchronized.
6. Stop and obtain explicit owner approval before destructive DB actions, credential/key rotations, production environment changes, or out-of-scope active testing against live hosts.

