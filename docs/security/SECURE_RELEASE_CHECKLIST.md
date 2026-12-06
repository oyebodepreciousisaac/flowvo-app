# Settlevo — Secure Release Checklist & DevSecOps Gates

> **Aligned Standards:** NIST SP 800-218 (SSDF v1.1), Microsoft SDL Release Gate  
> **Application Root:** `flowvo/` (`npm` / `package-lock.json`)

---

## 1. Pre-Merge / Pre-Release Verification Gates

All commands run from `flowvo/`:

- [x] **Git & Secret Hygiene:** `git status -s` & `git diff` confirm zero `.env*` files, private keys, plaintext secrets, customer PII, or debug artifacts staged.
- [x] **Type Safety:** `npx tsc --noEmit` exits `0`.
- [x] **Static Lint:** `npm run lint` (`eslint`) exits `0`.
- [x] **Production Bundle:** `npm run build` (`next build` `16.5.0`) compiles cleanly with zero errors across 44 routes.
- [x] **Full Security & Functional Regression Suite:** `npm test` (`vitest run`) passes 100% (`17/17` files, `125/125` tests, `0 failed`, `0 skipped`).
- [x] **Production Dependency Audit:** `npm audit --omit=dev` shows `found 0 vulnerabilities`.
- [x] **Auth / Tenant Isolation Check (Code Review):** Every new/modified route enforces `getCurrentSession()` (or cryptographic token/webhook signature) + `businessId` scoping + Zod schema + safe error responses.
- [x] **Financial & State Integrity Check:** Payment status changes occur server-side only after atomic guards (`update` with `status: { not: "PAID" }`) and provider verification; quote/invoice state transitions reject invalid backwards transitions (`409`).
- [x] **Documentation & Threat Model Sync:** `docs/security/` (`ASVS_CONTROL_MATRIX.md`, `VULNERABILITY_REGISTER.md`, `PENETRATION_TEST_PLAN_AND_RESULTS.md`, `SBOM_AND_DEPENDENCY_SECURITY.md`, `SECURITY_ASSESSMENT_REPORT.md`) & `docs/ARCHITECTURE.md` / `DATABASE_SCHEMA.md` synchronized.

---

## 2. CI/CD & Repository Posture (Current Baseline Gaps)

- `[VERIFIED]` No `.github/workflows/` CI/CD pipeline exists in the repository today (`git ls-files .github/` returned empty). Release gates rely on local verification and Vercel Git integration.
- **Recommended DevSecOps Hardening:**
  1. Enable GitHub Branch Protection on `main` (require PR checks + disallow force-push).
  2. Enable GitHub **Secret Scanning**, **Push Protection**, and **Dependabot Alerts** on `oyebodepreciousisaac/flowvo-app`.
  3. Add a non-secret GitHub Actions workflow running `npx tsc --noEmit`, `npm run lint`, `npm audit --omit=dev --audit-level=high`, and static unit tests on every PR.
  4. Verify Vercel environment isolation (separate Preview vs Production secrets/DBs so Preview deployments never point to production Neon DB or live Paystack/Stripe keys).

---

## 3. Rollback & Sign-Off

- **Rollback Path:** Vercel instant deployment promotion to previous verified commit + additive-only Prisma migration discipline (never auto-run destructive SQL).
- **Security Sign-Off Owner:** Platform Owner (`[Confirm live production domain & Vercel env vars before GO]`).
