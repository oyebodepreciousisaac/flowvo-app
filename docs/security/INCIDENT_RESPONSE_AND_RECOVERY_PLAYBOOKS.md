# Settlevo — Incident Response & Recovery Playbooks

> **Framework:** NIST SP 800-61 Rev. 3 (*CSF 2.0 Incident Response Community Profile*, Apr 2025) & NDPA 2023 / GAID 72-Hour Notification Timeline  
> **Authority Rule:** Do **not** rotate production encryption keys, delete accounts, or take production offline without explicit owner authorization unless executing an emergency containment step authorized by the platform owner.

---

## 1. Core Triage & Evidence Preservation Rules

1. **Preserve Evidence First:** Export matching Vercel logs, `ActivityLog` rows, and webhook payloads **before** deleting sessions or rotating secrets.
2. **Determine Regulatory Clock Early:** If personal data breach is confirmed with high risk to individuals, the platform owner (with legal counsel) must evaluate **NDPC 72-hour notification** obligations under NDPA 2023 / GAID.
3. **Never Overwrite `FIELD_ENCRYPTION_KEY` Blindly:** Rotating `FIELD_ENCRYPTION_KEY` without decrypt-and-reencrypt migration makes existing encrypted gateway keys and `paymentDetails` permanently unreadable.

---

## 2. Mandatory Incident Playbooks (8 Scenarios)

### Playbook 1: Suspected Account Takeover (Tenant User or Platform Admin)
- **Severity:** **Critical (Admin)** / **High (Tenant)**
- **First Actions (0–15 min):** Inspect login IPs/timestamps; check whether email/password/bank details/gateway keys were modified in `Business`.
- **Containment (Owner Approval):** Delete active `Session` rows for affected `userId` (or rotate `PLATFORM_ADMIN_SESSION_SECRET` + `PLATFORM_ADMIN_PASSWORD_HASH` for `/admin`); issue forced password reset; pause gateway payouts if bank/subaccount details were altered.
- **Recovery & Comms:** Verify clean bank/gateway settings with business owner; document timeline and add regression checks.

### Playbook 2: Cross-Tenant Data Exposure (IDOR / BOLA / Cache Leak)
- **Severity:** **Critical / High**
- **First Actions:** Identify exact vulnerable route/query and estimate affected `businessId` scope and time window.
- **Containment:** Deploy hotfix patch or disable affected endpoint (`503` feature flag) under owner approval; purge CDN/browser cache if cached responses involved.
- **Notification Decision Owner:** Platform Owner + Legal/Privacy Counsel (assess NDPC 72h reporting).

### Playbook 3: Exposed API Key or Environment Secret
- **Severity:** **Critical**
- **First Actions:** Identify secret type (`DATABASE_URL`, `FIELD_ENCRYPTION_KEY`, `PAYSTACK_SECRET_KEY`, `STRIPE_SECRET_KEY`, `RESEND_API_KEY`, `CRON_SECRET`, `PLATFORM_ADMIN_*`), exposure channel (Git history, logs, client bundle), and blast radius.
- **Containment:**
  - Provider secrets: Revoke and issue new keys in Vercel / Neon / Paystack / Stripe / Resend immediately.
  - `FIELD_ENCRYPTION_KEY`: Plan controlled dual-key re-encryption script before removing compromised key.
  - Git exposure: **Deleting in a new commit is insufficient** — rotate every exposed credential first, then decide with owner on `git filter-repo` history cleanup.

### Playbook 4: Payment / Webhook Compromise or Payment-State Manipulation
- **Severity:** **Critical**
- **First Actions:** Freeze automatic fulfillment triggers if fake `PAID` states suspected; compare Settlevo `Invoice` (`status`, `total`, `currency`, `paymentReference`, `gatewayPaymentId`) directly against **Paystack & Stripe dashboards** (authoritative ledger!).
- **Containment:** Rotate `STRIPE_WEBHOOK_SECRET` / `PAYSTACK_SECRET_KEY` / `RESEND_WEBHOOK_SECRET`; revert fraudulent `PAID` flags after ledger reconciliation.
- **Recovery:** Reconcile affected merchants/customers before re-enabling payouts.

### Playbook 5: Malicious or Leaked File / Document (Receipt Proof / Logo / Public Invoice)
- **Severity:** **High / Medium**
- **First Actions:** Identify affected `ActivityLog` (`payment.receipt_submitted`), `Business.logoUrl`, or public invoice link.
- **Containment:** Purge malicious `logoUrl` or `ActivityLog.detail` payload after preserving forensic hash; invalidate compromised capability tokens once token migration is in place.

### Playbook 6: Database Compromise or Unauthorized Export
- **Severity:** **Critical**
- **First Actions:** Inspect Neon audit/connection logs; capture suspicious query origins; stop unauthorized active connections.
- **Containment:** Rotate `DATABASE_URL` / `DIRECT_URL` credentials in Neon & Vercel; revoke exposed tenant tokens and `Session` rows; restore clean state **only in a separate staging branch** first before touching production.
- **Recovery Validation:** Verify row counts, encrypted field readability, and integrity checks.

### Playbook 7: Vulnerable Dependency or Compromised Package / Build Pipeline
- **Severity:** **High / Critical** (depending on reachability)
- **First Actions:** Run `npm audit --omit=dev` and inspect `flowvo/package-lock.json` integrity, GitHub commit history, and Vercel build logs.
- **Containment:** Assess reachability (`next@16.3.6` vs `zod@4.6.5`); upgrade pinned package cleanly (`npm install`), verify full `tsc`/`lint`/`build`/`vitest` suite, and deploy clean build.

### Playbook 8: Service Outage, Ransomware / Destructive Event, or Data Integrity Loss
- **Severity:** **Critical**
- **First Actions:** Verify health across Vercel status, Neon PostgreSQL status, and `/api/health`; avoid destructive manual SQL commands during panic.
- **Recovery:** Confirm Neon Point-in-Time Recovery (PITR) window (`[UNKNOWN — verify current Neon plan retention]`), test restore to an **isolated Neon branch**, verify schema/payments integrity, then switch/promote cleanly with owner approval.
