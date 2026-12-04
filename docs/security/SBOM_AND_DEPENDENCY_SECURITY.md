# Settlevo — Software Bill of Materials (SBOM) & Dependency Security

> **Audit Date:** December 4, 2026 (Phase 5 Post-Upgrade Verification)  
> **Manifests Verified:** `flowvo/package.json`, `flowvo/package-lock.json`  
> **Production Dependency Posture (`npm audit --omit=dev`):** **`found 0 vulnerabilities`**

---

## 1. Direct Production Dependencies Inventory (SBOM Core)

| Package | Installed Version | Purpose | Security Status (`npm audit --omit=dev`) | Action / Target |
| :--- | :---: | :--- | :---: | :--- |
| `next` | `16.5.0` | App Router framework, routing, SSR/API runtime | **Clean** (`SET-SEC-010` resolved) | Track future Next.js security patches |
| `react` | `19.2.8` | UI runtime | **Clean** | Monitor advisories |
| `react-dom` | `19.2.8` | DOM rendering | **Clean** | Monitor advisories |
| `@prisma/client` | `5.22.0` | PostgreSQL ORM client (`allowScripts` enabled) | **Clean** | Track Prisma 5.x/6.x security releases |
| `zod` | `4.6.7` | Server & client input validation | **Clean** (`SET-SEC-010` resolved) | Keep current |
| `bcryptjs` | `3.0.3` | Password hashing (cost 12) | **Clean** | Keep current |
| `nodemailer` | `10.6.3` | SMTP / fallback mail client | **Clean** (`SET-SEC-010` resolved) | Keep current |
| `web-push` | `4.0.0` | VAPID Web Push sender | **Clean** | Protected with `isSafePushEndpointUrl()` (`SET-SEC-009`) |
| `lucide-react` | `1.48.0` | UI icon library | **Clean** | Monitor advisories |

*Verified via `cd flowvo && npm audit --omit=dev`: **`found 0 vulnerabilities`**.*

---

## 2. Development-Only Dependency Status

Remaining advisories reported under full `npm audit` are scoped exclusively to local `devDependencies` (`vitest@2.1.9`, `@vitest/coverage-v8`, `vite`, `esbuild`, requiring semver-major upgrade to `vitest@5`).  
- **Production Exposure:** Not bundled into Next.js production server or browser runtime (`npm audit --omit=dev` confirms `0` vulnerabilities).
- **Developer Workstation Risk:** Do not expose Vitest UI or `next dev` directly to untrusted public networks; plan `vitest` major upgrade cleanly in a dedicated maintenance cycle.

---

## 3. Dependency & Upgrade Policy

1. **Controlled Upgrades Only:** Never run blind `npm audit fix --force` without inspecting SemVer breaking changes (`next` 16.5.0, `vitest` 5.x) and executing full `tsc`, `eslint`, `next build`, and `vitest run`.
2. **Lifecycle Script Discipline:** `package.json` explicitly configures `allowScripts` only for `@prisma/client@5.22.0`, `prisma@5.22.0`, and `@prisma/engines@5.22.0`. Maintain strict package-lock integrity (`npm ci` in CI).
3. **Full Lockfile SBOM Generation:** For formal CycloneDX export when CI is enabled, run `npx @cyclonedx/cyclonedx-npm --omit dev --output-file docs/security/sbom.cdx.json`.
