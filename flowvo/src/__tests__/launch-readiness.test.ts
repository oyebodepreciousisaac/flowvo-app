import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { parseBusinessBankDetails } from "@/lib/bank-details";
import { buildCsvDocument, escapeCsvCell } from "@/lib/csv";
import { sendEmail } from "@/lib/email";
import { generateInvoicePaymentLink } from "@/lib/invoice-payment";
import { getPaystackKeyMode, listPaystackBanks } from "@/lib/paystack";
import { isPublicPath } from "@/lib/public-paths";

describe("Launch Readiness — Paystack, Checklist Bank Parsing & Payment Link Safety", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("detects live vs test vs unconfigured Paystack key modes accurately", () => {
    expect(getPaystackKeyMode("sk_live_123456")).toBe("live");
    expect(getPaystackKeyMode("sk_test_123456")).toBe("test");
    expect(getPaystackKeyMode("custom_non_standard_key")).toBe("unknown");

    vi.stubEnv("PAYSTACK_SECRET_KEY", "");
    expect(getPaystackKeyMode(null)).toBe("unconfigured");
  });

  it("does not treat empty bank JSON as account details while preserving notes", () => {
    const trulyEmpty = parseBusinessBankDetails({
      bankName: null,
      bankAccountNumber: null,
      bankAccountName: null,
      paymentDetails: JSON.stringify({}),
    });
    expect(trulyEmpty.hasDetails).toBe(false);
    expect(trulyEmpty.accountNumber).toBeNull();

    const notesOnly = parseBusinessBankDetails({
      bankName: null,
      bankAccountNumber: null,
      bankAccountName: null,
      paymentDetails: JSON.stringify({ notes: "Call me after transfer" }),
    });
    expect(notesOnly.accountNumber).toBeNull();
    expect(notesOnly.bankName).toBeNull();
    expect(notesOnly.notes).toBe("Call me after transfer");

    const structured = parseBusinessBankDetails({
      bankName: null,
      bankAccountNumber: null,
      bankAccountName: null,
      paymentDetails: JSON.stringify({
        bankName: "OPay Digital Services",
        bankCode: "999992",
        accountNumber: "8012345678",
        accountName: "Adebayo Studio",
      }),
    });
    expect(structured.hasDetails).toBe(true);
    expect(structured.bankName).toBe("OPay Digital Services");
    expect(structured.accountNumber).toBe("8012345678");
  });

  it("includes popular Nigerian banks and fintechs even when Paystack bank API falls back", async () => {
    vi.stubEnv("PAYSTACK_SECRET_KEY", "");
    const res = await listPaystackBanks("nigeria");
    expect(res.status).toBe(true);
    const codes = new Set(res.banks.map((b) => b.code));
    expect(codes.has("058")).toBe(true); // GTBank
    expect(codes.has("999992")).toBe(true); // OPay
    expect(codes.has("999991")).toBe(true); // Palmpay
    expect(codes.has("50211")).toBe(true); // Kuda Bank
  });

  it("skips payment link generation when online payments are disabled on the business", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const result = await generateInvoicePaymentLink({
      invoice: {
        id: "inv_disabled_1",
        invoiceNumber: "INV-001",
        total: 2500000,
        currency: "NGN",
        customerEmail: "buyer@example.com",
        paymentLinkUrl: null,
        paymentReference: null,
      },
      business: {
        id: "biz_disabled_1",
        currency: "NGN",
        paymentsEnabled: false,
        paystackSubaccountCode: "ACCT_live_123",
      },
      origin: "https://settlevo.app",
    });

    expect(result.paymentLinkUrl).toBeNull();
    expect(result.paymentReference).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("surfaces an actionable warning when Paystack rejects subaccount payment initialization", async () => {
    vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_live_platform_key");
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          status: false,
          message: "Subaccount ACCT_test_old does not exist",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      )
    );

    const result = await generateInvoicePaymentLink({
      invoice: {
        id: "inv_sub_err_1",
        invoiceNumber: "INV-002",
        total: 1500000,
        currency: "NGN",
        customerEmail: "buyer@example.com",
        paymentLinkUrl: null,
        paymentReference: null,
      },
      business: {
        id: "biz_sub_err_1",
        currency: "NGN",
        paymentsEnabled: true,
        paymentGateway: "PAYSTACK",
        paystackSubaccountCode: "ACCT_test_old",
      },
      origin: "https://settlevo.app",
    });

    expect(result.paymentLinkUrl).toBeNull();
    expect(result.warning).toBeDefined();
    expect(result.warning).toContain("does not exist");
  });

  it("scrubs legacy Flowvo EMAIL_FROM branding and returns explicit Resend error details when rejected", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "re_live_mock_key");
    vi.stubEnv("EMAIL_FROM", "Flowvo <onboarding@resend.dev>");
    vi.stubEnv("GMAIL_USER", "");
    vi.stubEnv("GMAIL_APP_PASSWORD", "");
    vi.stubEnv("SMTP_USER", "");
    vi.stubEnv("SMTP_PASS", "");

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          message: "You can only send testing emails to your own email address",
        }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      )
    );

    const res = await sendEmail({
      to: "waitlist@business.ng",
      subject: "Reset your Settlevo password",
      html: "<p>Reset link</p>",
    });

    expect(res.success).toBe(false);
    expect(res.error).toContain("testing emails");
    const sentBody = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body));
    expect(sentBody.from).toBe("Settlevo <onboarding@resend.dev>");
  });

  it("rejects password reset cleanly when token is invalid or missing", async () => {
    const { POST } = await import("@/app/api/auth/reset-password/route");
    const res = await POST(
      new NextRequest("http://localhost:3000/api/auth/reset-password", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          token: "nonexistent-reset-token-xyz",
          password: "NewStrongPassword!123",
          confirmPassword: "NewStrongPassword!123",
        }),
      })
    );
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain("invalid or has expired");
  });

  it("escapes CSV cells safely and neutralizes spreadsheet formula injection", () => {
    expect(escapeCsvCell('=cmd|"calc"!A0')).toBe('"\'=cmd|""calc""!A0"');
    expect(escapeCsvCell("+2348012345678")).toBe('"\'+2348012345678"');
    expect(escapeCsvCell("@SUM(A1:A5)")).toBe('"\'@SUM(A1:A5)"');
    expect(escapeCsvCell("Adaeze Solar Ltd")).toBe('"Adaeze Solar Ltd"');

    const doc = buildCsvDocument(["Customer", "Total"], [["=1+1", "50000.00"]]);
    expect(doc).toBe('"Customer","Total"\n"\'=1+1","50000.00"');
  });

  it("allows unauthenticated public access to /privacy and /terms legal pages", () => {
    expect(isPublicPath("/privacy")).toBe(true);
    expect(isPublicPath("/terms")).toBe(true);
  });
});
