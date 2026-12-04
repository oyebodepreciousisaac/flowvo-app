# Settlevo — Secure Release Checklist & DevSecOps Gates

> **Aligned Standards:** NIST SP 800-218 (SSDF v1.1), Microsoft SDL Release Gate  
> **Application Root:** `flowvo/` (`npm` / `package-lock.json`)

---

## 1. Pre-Merge / Pre-Release Verification Gates

All commands run from `flowvo/`:

- [ ] **Git & Secret Hygiene:** `git status -s` & `git diff` confirm zero `.env*` files, private keys, plaintext secrets, customer PII, or debug artifacts staged.
- [ ] **Type Safety:** `npx tsc --noEmit` exits `0`.
- [ ] **Static Lint:** `npm run lint` (`eslint`) exits `0`.
- [ ] **Production Bundle:** `npm run build` (`next build`) compiles cleanly with zero errors.
- [ ] **Full Security & Functional Regression Suite:** `npm test` (`vitest run`) passes 100% (`0 failed`, `0 skipped`).
- [ ] **Production Dependency Audit:** `npm audit --omit=dev` shows zero unassessed critical/high reachable CVEs.
- [ ] **Auth / Tenant Isolation Check (Code Review):** Every new/modified route enforces `getCurrentSession()` (or cryptographic token/webhook signature) + `businessId` scoping + Zod schema + safe error responses.
- [ ] **Financial & State Integrity Check:** Payment status changes occur server-side only after atomic guards and provider verification; quote/invoice state transitions reject invalid backwards transitions.
- [ ] **Documentation & Threat Model Sync:** Update `docs/security/ASVS_CONTROL_MATRIX.md`, `VULNERABILITY_REGISTER.md`, and `ARCHITECTURE.md` if trust boundaries, routes, or schemas changed.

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
