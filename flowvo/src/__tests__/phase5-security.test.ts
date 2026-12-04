import { describe, it, expect, afterEach, vi } from "vitest";
import crypto from "crypto";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  isSameOrigin,
  escapeSafeHref,
  sanitizeEmailHeaderDisplayName,
  sanitizeInternalRedirectPath,
  verifyRasterImageDataUrl,
  isSafePushEndpointUrl,
  isSafeLogoUrl,
} from "@/lib/security";
import {
  generateInvoiceToken,
  getPublicInvoicePath,
  getPublicInvoicePrintPath,
} from "@/lib/invoice";
import { isValidGoogleReviewUrl } from "@/lib/review";
import { verifyStripeWebhookSignature } from "@/lib/stripe";
import { processInvoicePaymentSuccess } from "@/lib/invoice-payment";
import { reviewRequestHtml } from "@/lib/email-templates/review-request";
import { POST as acceptQuotePost } from "@/app/api/quotes/[id]/accept/route";
import { POST as tutorialDismissPost } from "@/app/api/business/tutorial-dismiss/route";
import {
  POST as resendWebhookPost,
  verifyResendSvixSignature,
} from "@/app/api/webhooks/resend/route";
import * as authLib from "@/lib/auth";

describe("Phase 5 Security Hardening & Regression Suite", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  describe("SET-SEC-001: Quote Accept Response Does Not Leak Business Secrets", () => {
    it("strips business payment/push secrets and lead object when returning an ACCEPTED quote", async () => {
      const sentinelPaystack = "sk_live_sentinel_secret_99999";
      const sentinelStripe = "sk_live_stripe_sentinel_88888";
      const sentinelPush = '[{"endpoint":"https://fcm.googleapis.com/fcm/send/secret"}]';
      const sentinelPaymentDetails = "Sort: 04-00-04 Acc: 98765432";

      vi.spyOn(prisma.quote, "findUnique").mockResolvedValue({
        id: "quote_sec_001",
        quoteToken: "tok_quote_sec_001",
        status: "ACCEPTED",
        total: 50000,
        currency: "GBP",
        billingMode: "UPFRONT",
        depositPercent: null,
        acceptedAt: new Date("2026-12-01T10:00:00Z"),
        lead: {
          id: "lead_sec_001",
          customerName: "Ada Customer",
          email: "ada@example.com",
          phone: "+447700900123",
          notes: "Private lead notes",
        },
        business: {
          id: "biz_sec_001",
          name: "Secure Studio",
          email: "owner@securestudio.test",
          phone: "+447700900000",
          notificationPhone: null,
          currency: "GBP",
          paymentGateway: "MANUAL",
          paymentDetails: sentinelPaymentDetails,
          bankName: "Monzo",
          bankAccountNumber: "12345678",
          bankAccountName: "Secure Studio Ltd",
          paystackSecretKey: sentinelPaystack,
          stripeSecretKey: sentinelStripe,
          pushSubscriptions: sentinelPush,
        },
        jobs: [],
        invoices: [
          {
            id: "inv_sec_001",
            invoiceNumber: "INV-099",
            invoiceToken: "tok_inv_sec_001",
            status: "SENT",
            paymentPhase: "FULL",
            paymentLinkUrl: "https://app.settlevo.com/invoices/view/tok_inv_sec_001",
            paymentReference: null,
            total: 50000,
            currency: "GBP",
          },
        ],
      } as never);

      const req = new NextRequest("https://app.settlevo.com/api/quotes/tok_quote_sec_001/accept", {
        method: "POST",
        headers: { origin: "https://app.settlevo.com" },
      });

      const res = await acceptQuotePost(req, {
        params: Promise.resolve({ id: "tok_quote_sec_001" }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      const serialized = JSON.stringify(body);

      expect(body.ok).toBe(true);
      expect(body.quote.business).toBeUndefined();
      expect(body.quote.lead).toBeUndefined();
      expect(serialized).not.toContain(sentinelPaystack);
      expect(serialized).not.toContain(sentinelStripe);
      expect(serialized).not.toContain(sentinelPush);
      expect(serialized).not.toContain("Private lead notes");
      expect(body.invoice.invoiceToken).toBe("tok_inv_sec_001");
    });
  });

  describe("SET-SEC-002: Capability Token Generation & Canonical Public Paths", () => {
    it("generates 256-bit hex tokens and prefers invoiceToken in public/print paths", () => {
      const tokenA = generateInvoiceToken();
      const tokenB = generateInvoiceToken();

      expect(tokenA).toMatch(/^[0-9a-f]{64}$/);
      expect(tokenA).not.toBe(tokenB);

      expect(getPublicInvoicePath({ id: "cm123", invoiceToken: "tok_abc" })).toBe(
        "/invoices/view/tok_abc"
      );
      expect(getPublicInvoicePrintPath({ id: "cm123", invoiceToken: "tok_abc" })).toBe(
        "/invoices/tok_abc/print"
      );
    });
  });

  describe("SET-SEC-003: Resend Svix Webhook Signature & Cross-Tenant Isolation", () => {
    const rawSecret = crypto.randomBytes(32);
    const whsecSecret = `whsec_${rawSecret.toString("base64")}`;

    function signSvix(svixId: string, svixTimestamp: string, rawBody: string) {
      const hmac = crypto
        .createHmac("sha256", rawSecret)
        .update(`${svixId}.${svixTimestamp}.${rawBody}`, "utf8")
        .digest("base64");
      return `v1,${hmac}`;
    }

    it("accepts valid Svix HMAC signatures and rejects tampered payloads, non-digit or stale timestamps", () => {
      const nowSec = 1_760_000_000;
      const body = JSON.stringify({ type: "email.bounced", data: { to: ["a@example.com"] } });
      const svixId = "msg_test_123";
      const validSig = signSvix(svixId, String(nowSec), body);

      expect(
        verifyResendSvixSignature({
          rawBody: body,
          svixId,
          svixTimestamp: String(nowSec),
          svixSignature: validSig,
          secret: whsecSecret,
          nowSec,
        })
      ).toBe(true);

      // Tampered payload
      expect(
        verifyResendSvixSignature({
          rawBody: body + " ",
          svixId,
          svixTimestamp: String(nowSec),
          svixSignature: validSig,
          secret: whsecSecret,
          nowSec,
        })
      ).toBe(false);

      // Expired timestamp (> 300s old)
      expect(
        verifyResendSvixSignature({
          rawBody: body,
          svixId,
          svixTimestamp: String(nowSec - 600),
          svixSignature: signSvix(svixId, String(nowSec - 600), body),
          secret: whsecSecret,
          nowSec,
        })
      ).toBe(false);

      // Non-digit timestamp
      expect(
        verifyResendSvixSignature({
          rawBody: body,
          svixId,
          svixTimestamp: "not-a-timestamp",
          svixSignature: validSig,
          secret: whsecSecret,
          nowSec,
        })
      ).toBe(false);
    });

    it("rejects unauthorized Resend POST requests with 401 when signature is invalid", async () => {
      process.env.RESEND_WEBHOOK_SECRET = whsecSecret;
      const req = new NextRequest("https://app.settlevo.com/api/webhooks/resend", {
        method: "POST",
        headers: {
          "svix-id": "msg_bad",
          "svix-timestamp": String(Math.floor(Date.now() / 1000)),
          "svix-signature": "v1,aW52YWxpZA==",
        },
        body: JSON.stringify({ type: "email.bounced", data: { to: ["victim@example.com"] } }),
      });

      const res = await resendWebhookPost(req);
      expect(res.status).toBe(401);
    });

    it("refuses cross-tenant bounce updates when fallback email matches multiple businesses", async () => {
      process.env.RESEND_WEBHOOK_SECRET = whsecSecret;
      const nowSec = Math.floor(Date.now() / 1000);
      const payload = JSON.stringify({
        type: "email.bounced",
        data: { to: ["shared@example.com"] },
      });
      const svixId = "msg_ambiguous";

      vi.spyOn(prisma.invoice, "findMany").mockResolvedValue([
        { id: "inv_a", businessId: "biz_a", customerEmail: "shared@example.com" },
        { id: "inv_b", businessId: "biz_b", customerEmail: "shared@example.com" },
      ] as never);
      const updateSpy = vi.spyOn(prisma.invoice, "update").mockResolvedValue({} as never);

      const req = new NextRequest("https://app.settlevo.com/api/webhooks/resend", {
        method: "POST",
        headers: {
          "svix-id": svixId,
          "svix-timestamp": String(nowSec),
          "svix-signature": signSvix(svixId, String(nowSec), payload),
        },
        body: payload,
      });

      const res = await resendWebhookPost(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.updatedCount).toBe(0);
      expect(updateSpy).not.toHaveBeenCalled();
    });
  });

  describe("SET-SEC-004 & SET-SEC-005: Stripe Signature Timestamp & Key Rotation", () => {
    it("rejects non-numeric timestamps and supports rotated multi-v1 headers", () => {
      const secret = "whsec_stripe_rotation_secret";
      const payload = JSON.stringify({ id: "evt_1", type: "checkout.session.completed" });
      const nowSec = Math.floor(Date.now() / 1000);

      expect(verifyStripeWebhookSignature(payload, "t=abc,v1=deadbeef", secret)).toBe(false);

      const validMac = crypto
        .createHmac("sha256", secret)
        .update(`${nowSec}.${payload}`)
        .digest("hex");
      const rotatedHeader = `t=${nowSec},v1=0000000000000000000000000000000000000000000000000000000000000000,v1=${validMac}`;
      expect(verifyStripeWebhookSignature(payload, rotatedHeader, secret)).toBe(true);
    });
  });

  describe("SET-SEC-006: Atomic Paid Transition Lock (Idempotency)", () => {
    it("treats Prisma P2025 concurrent transition conflict as alreadyPaid without throwing", async () => {
      vi.spyOn(prisma.invoice, "findUnique").mockResolvedValue({
        id: "inv_race_001",
        status: "SENT",
        businessId: "biz_race_001",
        invoiceNumber: "INV-007",
        customerName: "Race Client",
        customerEmail: "race@example.com",
        total: 10000,
        currency: "GBP",
        paidAt: null,
        business: { id: "biz_race_001", name: "Race Biz", email: "race@biz.test" },
        job: null,
        lead: null,
        reviewRequests: [],
      } as never);

      vi.spyOn(prisma.invoice, "update").mockRejectedValue(
        Object.assign(new Error("Record to update not found"), { code: "P2025" })
      );
      const logSpy = vi.spyOn(prisma.activityLog, "create").mockResolvedValue({} as never);

      const result = await processInvoicePaymentSuccess({
        invoiceId: "inv_race_001",
        gatewayPaymentId: "pi_race_123",
      });

      expect(result.ok).toBe(true);
      expect(result.alreadyPaid).toBe(true);
      expect(logSpy).not.toHaveBeenCalled();
    });
  });

  describe("SET-SEC-007: Strict Exact-Origin CSRF Matching", () => {
    it("rejects prefix-spoofed subdomain/extension origins and accepts exact origins", () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      process.env.NEXTAUTH_URL = "https://app.settlevo.com";
      process.env.NEXT_PUBLIC_APP_URL = "https://settlevo.app";

      const spoofReq = new Request("https://app.settlevo.com/api/quotes", {
        method: "POST",
        headers: { origin: "https://app.settlevo.com.evil.com" },
      });
      expect(isSameOrigin(spoofReq)).toBe(false);

      const missingOriginReq = new Request("https://app.settlevo.com/api/quotes", {
        method: "POST",
      });
      expect(isSameOrigin(missingOriginReq)).toBe(false);

      const validReq = new Request("https://app.settlevo.com/api/quotes", {
        method: "POST",
        headers: { origin: "https://app.settlevo.com" },
      });
      expect(isSameOrigin(validReq)).toBe(true);

      const validPublicAppReq = new Request("https://settlevo.app/api/quotes", {
        method: "POST",
        headers: { origin: "https://settlevo.app" },
      });
      expect(isSameOrigin(validPublicAppReq)).toBe(true);
    });
  });

  describe("SET-SEC-009: SSRF Protection on Web Push Subscriptions", () => {
    it("blocks internal IPs, localhost, HTTP, and arbitrary domains while allowing browser push services", () => {
      expect(isSafePushEndpointUrl("http://fcm.googleapis.com/fcm/send/abc")).toBe(false);
      expect(isSafePushEndpointUrl("https://127.0.0.1/hook")).toBe(false);
      expect(isSafePushEndpointUrl("https://169.254.169.254/latest/meta-data/")).toBe(false);
      expect(isSafePushEndpointUrl("https://192.168.1.50/push")).toBe(false);
      expect(isSafePushEndpointUrl("https://evil.example.com/push")).toBe(false);
      expect(isSafePushEndpointUrl("https://user:pass@fcm.googleapis.com/fcm/send/abc")).toBe(false);

      expect(isSafePushEndpointUrl("https://fcm.googleapis.com/fcm/send/token123")).toBe(true);
      expect(isSafePushEndpointUrl("https://updates.push.services.mozilla.com/wpush/v2/abc")).toBe(true);
      expect(isSafePushEndpointUrl("https://web.push.apple.com/QAbc123")).toBe(true);
      expect(isSafePushEndpointUrl("https://wns2-bl2p.notify.windows.com/w/?token=xyz")).toBe(true);
    });
  });

  describe("SET-SEC-011: Open Redirect Hardening", () => {
    it("blocks external URLs, protocol-relative URLs, backslashes, and CRLF", () => {
      expect(sanitizeInternalRedirectPath("https://evil.com")).toBe("/dashboard");
      expect(sanitizeInternalRedirectPath("//evil.com/phish")).toBe("/dashboard");
      expect(sanitizeInternalRedirectPath("/\\evil.com")).toBe("/dashboard");
      expect(sanitizeInternalRedirectPath("/dashboard\r\nSet-Cookie: a=b")).toBe("/dashboard");
      expect(sanitizeInternalRedirectPath("/invoices/inv_123?tab=paid")).toBe(
        "/invoices/inv_123?tab=paid"
      );
    });
  });

  describe("SET-SEC-012: HTML Escaping, Safe Hrefs & Email Header Sanitisation", () => {
    it("blocks javascript: URLs, strips CRLF from From names, and escapes HTML in review emails", () => {
      expect(escapeSafeHref("javascript:alert(1)")).toBe("#");
      expect(escapeSafeHref("data:text/html,<script>alert(1)</script>")).toBe("#");
      expect(escapeSafeHref('https://example.com/?a=1&b="2"')).toBe(
        "https://example.com/?a=1&amp;b=&quot;2&quot;"
      );

      expect(sanitizeEmailHeaderDisplayName('Evil\r\nBcc: victim@test.com <"spoof">')).toBe(
        "EvilBcc: victim@test.com spoof"
      );

      const html = reviewRequestHtml({
        customerName: "<img src=x onerror=alert(1)>",
        businessName: "<script>alert(9)</script>Bakery",
        serviceType: "<b>Cake</b>",
        googleReviewUrl: "javascript:alert(2)",
        unsubscribeUrl: "https://app.settlevo.com/unsubscribe/tok_1",
      });

      expect(html).not.toContain("<script>");
      expect(html).not.toContain("javascript:alert");
      expect(html).toContain("&lt;script&gt;alert(9)&lt;/script&gt;Bakery");
    });
  });

  describe("SET-SEC-013: Raster Image Magic Bytes & SVG Rejection", () => {
    it("accepts real PNG/JPEG magic bytes and rejects fake MIME data URLs & SVG logos", () => {
      const realPngHeader = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
        0x52,
      ]).toString("base64");
      const validPngUrl = `data:image/png;base64,${realPngHeader}`;
      expect(verifyRasterImageDataUrl(validPngUrl).valid).toBe(true);
      expect(isSafeLogoUrl(validPngUrl)).toBe(true);

      const fakeTextAsPng = `data:image/png;base64,${Buffer.from("<script>alert(1)</script>").toString("base64")}`;
      expect(verifyRasterImageDataUrl(fakeTextAsPng).valid).toBe(false);
      expect(isSafeLogoUrl(fakeTextAsPng)).toBe(false);

      const svgPayload = `data:image/svg+xml;base64,${Buffer.from("<svg onload=alert(1)/>").toString("base64")}`;
      expect(isSafeLogoUrl(svgPayload)).toBe(false);
      expect(isSafeLogoUrl("http://insecure.example.com/logo.png")).toBe(false);
      expect(isSafeLogoUrl("https://cdn.example.com/logo.png")).toBe(true);
    });
  });

  describe("SET-SEC-018: Strict Google Review URL Host Validation", () => {
    it("rejects spoofed lookalike domains and accepts verified Google Review hosts", () => {
      expect(isValidGoogleReviewUrl("https://evil.com/g.page/r/Cy123/review")).toBe(false);
      expect(isValidGoogleReviewUrl("https://www.google.com/search?q=phish")).toBe(false);
      expect(isValidGoogleReviewUrl("https://g.page/")).toBe(false);
      expect(isValidGoogleReviewUrl("https://g.page/r/Cy123456/review")).toBe(true);
      expect(isValidGoogleReviewUrl("https://www.google.com/maps/place/Settlevo")).toBe(true);
    });
  });

  describe("First-Time Tutorial Dismissal Route Security", () => {
    it("enforces same-origin CSRF (403) and session authentication (401)", async () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      process.env.NEXTAUTH_URL = "https://app.settlevo.com";

      const crossOriginReq = new NextRequest("https://app.settlevo.com/api/business/tutorial-dismiss", {
        method: "POST",
        headers: { origin: "https://evil.example.com" },
      });
      const csrfRes = await tutorialDismissPost(crossOriginReq);
      expect(csrfRes.status).toBe(403);

      vi.spyOn(authLib, "getCurrentSession").mockResolvedValue(null);
      const unauthReq = new NextRequest("https://app.settlevo.com/api/business/tutorial-dismiss", {
        method: "POST",
        headers: { origin: "https://app.settlevo.com" },
      });
      const unauthRes = await tutorialDismissPost(unauthReq);
      expect(unauthRes.status).toBe(401);
    });
  });
});
