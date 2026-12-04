# Settlevo — Security Exceptions & Risk Acceptance Log

> **Policy:** Only time-bounded, explicitly approved exceptions with documented compensating controls may be recorded here. **No P0/Critical finding may be waived permanently.**

| Exception ID | Related Finding | Risk Accepted / Limitation | Compensating Controls Today | Owner | Expiry / Review Date |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **EXC-001** | `SET-SEC-014` | In-memory rate limiter (`src/lib/security.ts`) resets across serverless cold starts and is per-instance only in V1 | `bcrypt` cost 12 slows offline/online guesses; Vercel edge mitigates basic network bursts; distributed Redis limiter (`@upstash/redis`) planned for V2 | Platform Owner | **2027-03-04** (or before multi-region scale) |
| **EXC-002** | `SET-SEC-015` | Static CSP includes `'unsafe-inline'` for `script-src` & `style-src` due to Next.js inline theme/hydration behavior (`next.config.ts:53-54`) | Output escaping (`escapeHtml`), zero user-controlled `dangerouslySetInnerHTML`, `X-Frame-Options: DENY`, `object-src 'none'`, `base-uri 'self'` | Platform Owner | **2027-03-04** (evaluate nonce-based CSP in Next.js proxy) |
| **EXC-003** | `SET-SEC-010` *(partial)* | `next@16.3.6` carries Critical advisories for `"use cache"` and `next/image` SVG optimization (`GHSA-3w37-...`, `GHSA-2464-...`) until upgraded to `16.5.0+` | **Provisional temporary mitigation only:** Settlevo does not use React `"use cache"` directives, Server Actions, Edge middleware secrets, or `next/image` remote SVG optimization (`unoptimized` / standard `<img>`). Upgrade to `next >=16.5.0` queued in P1 | Platform Owner | **2027-01-04** (30-day hard upgrade window) |
