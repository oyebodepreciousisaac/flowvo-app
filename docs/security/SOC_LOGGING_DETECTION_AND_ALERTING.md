# Settlevo — SOC Logging, Detection & Alerting Specification

> **Assessment Date:** December 4, 2026  
> **Honest Scope:** This specification defines Settlevo's event taxonomy, log sanitization rules, and detection/triage design. **Important:** Writing structured logs in Next.js does **not** create a staffed 24/7 SOC; log aggregation, alerting sinks, and human on-call response remain operational responsibilities of the platform owner and integrated hosting/monitoring tools.

---

## 1. Current Telemetry vs Gaps (Verified)

| Capability | Current Repository State | Honest Gap |
| :--- | :--- | :--- |
| **Business Activity Feed** | `ActivityLog` (`prisma/schema.prisma:230-252`) records domain events (`quote.accepted`, `invoice.paid`, etc.) and powers the in-app notification bell & `/admin` recent 20 events | Mixes business notifications with audit records; stores raw PII (`email`, `phone`) & 2.8MB base64 receipts (`SET-SEC-018`) |
| **Security Auth / Admin Logs** | `console.warn("[admin-login] Failed login attempt...")` (`api/admin/auth/login/route.ts`); standard `console.error` in API catch blocks | No correlation IDs (`requestId`), inconsistent format, missing failed tenant login/reset/IDOR denial logs, raw `err` objects logged |
| **Centralized Log Drain & SIEM** | Vercel runtime stdout logs (`[ASSUMPTION]` default Vercel log retention) | **No** external immutable log sink, automated threshold alerting, or SIEM integration configured in repo |

---

## 2. Safe Logging Standard (Mandatory for All New Security Events)

Every security-relevant log entry should emit compact single-line JSON (`src/lib/security-logger.ts` planned for Phase 5):
```json
{
  "ts": "2026-12-04T07:15:00.000Z",
  "level": "WARN",
  "event": "auth.admin_login_failed",
  "actorType": "anonymous",
  "ip": "203.0.113.10",
  "tenantId": null,
  "resource": "/api/admin/auth/login",
  "result": "DENIED",
  "reason": "invalid_credentials",
  "requestId": "req_..."
}
```

**Strictly Never Log:** Passwords, `settlevo_session`, `settlevo_admin_session`, bearer tokens (`CRON_SECRET`), `FIELD_ENCRYPTION_KEY`, Paystack/Stripe secrets, full bank account numbers, raw card/payment payloads, or full base64 receipt/logo blobs. Strip control characters (`\r`, `\n`, `\t`) from untrusted strings before logging to prevent log injection.

---

## 3. Prioritized Detection Use Cases

| Detection ID | Event Trigger / Data Source | Detection Logic | Severity | False-Positive Notes | Destination & Triage Action |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **DET-01** | **Admin Brute-Force / Abuse** (`/api/admin/auth/login`) | >= 5 `401` or `429` responses within 15 min from single IP or targeting `admin` | **High** | Owner mistyping password during setup | Alert owner email/Slack webhook; inspect source IP & verify Vercel WAF rules |
| **DET-02** | **Tenant Credential Stuffing** (`/api/auth/login`) | > 20 failed logins (`401`/`429`) across distinct emails from 1 IP in 15 min | **High** | Shared office/mobile carrier NAT (`MTN`/`Airtel` CGNAT in NG) | Check IP ASN, account distribution, and suspicious successful login immediately following failures |
| **DET-03** | **Password Reset Storm** (`/api/auth/forgot-password`) | Spike in reset requests targeting a single email or across > 10 emails from 1 IP | **Medium** | Legitimate forgetful user clicking twice | Confirm per-email throttling; warn targeted business owner |
| **DET-04** | **Webhook Signature / Replay Failures** (`/api/webhooks/{paystack,stripe,resend}`) | Any `401` signature mismatch or timestamp drift rejection on webhook route | **High** | Misconfigured webhook secret immediately after rotation | Check deployment env changes first; inspect payload & IP; block replay source if malicious |
| **DET-05** | **Cross-Tenant / Token Enumeration** (`404`/`403` bursts) | Single session or IP hitting > 15 `404`/`403` on `/api/{leads,quotes,jobs,invoices}/[id]` or `/q/*`, `/invoices/view/*` | **High** | Broken bookmark or deleted record in browser tab | Inspect user `businessId` vs target IDs; revoke compromised session if scanning confirmed |
| **DET-06** | **Payment State Anomaly** (`invoice-payment.ts`) | Amount/currency mismatch (`400`) or duplicate concurrent `PAID` collision | **Critical** | Customer switching currency mid-checkout | Cross-check Paystack/Stripe dashboard transaction ID against DB `Invoice` before trusting settlement |
| **DET-07** | **Suspected SSRF Registration** (`/api/notifications/push`) | Rejected push `endpoint` containing private IP, `localhost`, or non-HTTPS scheme | **High** | Broken local dev browser subscription test | Inspect tenant account (`businessId`, recent login IP); block/suspend tenant if deliberate probe |
| **DET-08** | **Unauthorized Cron Invocation** (`/api/cron/*`) | `401` or `500` on cron endpoints from non-Vercel IP | **Medium** | Manual curl test during setup | Verify `CRON_SECRET` intact and rotate if leaked |
| **DET-09** | **Platform Admin Access** (`/admin`) | Successful sign-in or sensitive telemetry view | **Informational** | Normal owner usage | Audit login time/IP against known owner activity |

---

## 4. Tiered Triage Model (Proportionate Solo/Small-Team Operations)

- **Tier 1 (Automated Alert / Owner Quick Triage):** Deduplicate burst alerts, verify whether activity aligns with recent deploy or owner action, record timestamp & `requestId`.
- **Tier 2 (Scoped Investigation):** Query Vercel runtime logs + `ActivityLog` + Neon `Session` table for affected `businessId` / `userId`, build exact timeline, confirm scope of impact.
- **Tier 3 (Containment & Recovery Lead):** Execute corresponding playbook in [`INCIDENT_RESPONSE_AND_RECOVERY_PLAYBOOKS.md`](./INCIDENT_RESPONSE_AND_RECOVERY_PLAYBOOKS.md); preserve evidence before mutating state; document root cause & post-incident controls.
