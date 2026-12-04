# Settlevo — Software Bill of Materials (SBOM) & Dependency Security

> **Audit Date:** December 4, 2026  
> **Manifests Verified:** `flowvo/package.json`, `flowvo/package-lock.json` (`npm 11.19.0`, `Node v24.21.0`)  
> **Dependency Footprint:** `45` production dependencies | `555` devDependencies | `638` total installed packages (`npm audit --json`)

---

## 1. Direct Production Dependencies Inventory (SBOM Core)

| Package | Installed Version | Purpose | Security Status (`npm audit --omit=dev`) | Action / Target |
| :--- | :---: | :--- | :---: | :--- |
| `next` | `16.3.6` | App Router framework, routing, SSR/API runtime | **CRITICAL (`<=16.4.4`)** | Plan controlled upgrade to `16.5.0+` + full build/test check |
| `react` | `19.2.8` | UI runtime | Clean | Monitor advisories |
| `react-dom` | `19.2.8` | DOM rendering | Clean | Monitor advisories |
| `@prisma/client` | `5.22.0` | PostgreSQL ORM client (`allowScripts` enabled) | Clean | Track Prisma 5.x/6.x security releases |
| `zod` | `4.6.5` | Server & client input validation | **HIGH (`<4.6.6`, GHSA-mrhx-c7xc-m3w5)** | **Upgrade to `>=4.6.6` immediately in Phase 5** (directly reachable!) |
| `bcryptjs` | `3.0.3` | Password hashing (cost 12) | Clean | Keep current |
| `nodemailer` | `10.0.12` | SMTP / fallback mail client | **MODERATE (`<=10.1.3`)** | Upgrade to `>=10.1.4` |
| `web-push` | `4.0.0` | VAPID Web Push sender | Clean | Mitigate SSRF (`SET-SEC-009`) in wrapper |
| `lucide-react` | `1.48.0` | UI icon library | Clean | Monitor advisories |

*Note: Transitive production dependency `source-map-js` (`1.0.0 - 1.2.1`) also flags a **High** event-loop DoS advisory (`GHSA-68fv-2mgg-jv7q`).*

---

## 2. Development-Only Dependency Findings (17 Dev Advisories)

`npm audit --json` reported `17` additional moderate/critical advisories strictly scoped to `devDependencies` (`vitest@2.1.9`, `@vitest/coverage-v8`, `vite <=6.4.3`, `vite-node`, `@typescript-eslint/*`, `minimatch`, `esbuild`).  
- **Production Exposure:** Not bundled into Next.js production server or browser runtime (`--omit=dev` confirms exclusion).
- **Developer Workstation Risk:** `vitest` / `vite` advisories require careful handling in local dev (do not expose Vitest UI or `next dev` to untrusted networks; plan controlled `vitest` major upgrade in maintenance cycle).

---

## 3. Dependency & Upgrade Policy

1. **Controlled Upgrades Only:** Never run blind `npm audit fix --force` without inspecting SemVer breaking changes (`next` 16.5.0, `vitest` 5.x) and executing full `tsc`, `eslint`, `next build`, and `vitest run`.
2. **Lifecycle Script Discipline:** `package.json` explicitly configures `allowScripts` only for `@prisma/client@5.22.0`, `prisma@5.22.0`, and `@prisma/engines@5.22.0`. Maintain strict package-lock integrity (`npm ci` in CI).
3. **Full Lockfile SBOM Generation:** For formal CycloneDX export when CI is enabled, run `npx @cyclonedx/cyclonedx-npm --omit dev --output-file docs/security/sbom.cdx.json`.
