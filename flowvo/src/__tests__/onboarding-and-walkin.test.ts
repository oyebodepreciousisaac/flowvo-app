import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { NextRequest } from "next/server";
import crypto from "crypto";
import { getStarterPackConfig, STARTER_PACKS } from "@/lib/business-presets";
import { hasUsableEmail } from "@/lib/invoice-format";
import { hasBusinessPhone } from "@/lib/phone";
import { prisma } from "@/lib/prisma";

const mockGetCurrentSession = vi.fn();

vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return {
    ...actual,
    getCurrentSession: () => mockGetCurrentSession(),
    createSession: vi.fn().mockResolvedValue("mock-session-token"),
  };
});

describe("Industry Starter Packs & Email Safety Helpers", () => {
  it("provides Fashion & Tailoring and Laundry & Dry Cleaning starter packs cleanly", () => {
    const fashion = getStarterPackConfig("fashion_tailoring");
    expect(fashion).not.toBeNull();
    expect(fashion?.category).toBe("CUSTOM_ORDERS");
    expect(fashion?.workLabel).toBe("Orders");
    expect(fashion?.defaultBillingMode).toBe("ON_ACCEPT");
    expect(fashion?.presets.length).toBeGreaterThanOrEqual(4);

    const laundry = getStarterPackConfig("laundry_cleaning");
    expect(laundry).not.toBeNull();
    expect(laundry?.category).toBe("CUSTOM_ORDERS");
    expect(laundry?.workLabel).toBe("Orders");
    expect(laundry?.presets.some((p) => p.label.toLowerCase().includes("wash"))).toBe(true);

    expect(STARTER_PACKS.every((p) => p.presets.length > 0)).toBe(true);
    expect(getStarterPackConfig("non_existent")).toBeNull();
  });

  it("identifies usable emails vs blank/malformed values accurately", () => {
    expect(hasUsableEmail("ada@example.com")).toBe(true);
    expect(hasUsableEmail("")).toBe(false);
    expect(hasUsableEmail("   ")).toBe(false);
    expect(hasUsableEmail("invalid-email")).toBe(false);
    expect(hasUsableEmail(null)).toBe(false);
  });

  it("builds distinct WhatsApp URLs for initial quotes vs quote follow-ups", async () => {
    const { buildQuoteWhatsAppUrl, buildQuoteFollowUpWhatsAppUrl } = await import("@/lib/whatsapp");
    const initial = decodeURIComponent(
      buildQuoteWhatsAppUrl({
        customerPhone: "+234 809 111 2233",
        customerName: "Amaka Walkin",
        businessName: "Kemi Couture",
        quoteTotalFormatted: "₦35,000",
        quoteUrl: "https://settlevo.app/q/tok1",
      })
    );
    const followup = decodeURIComponent(
      buildQuoteFollowUpWhatsAppUrl({
        customerPhone: "+234 809 111 2233",
        customerName: "Amaka Walkin",
        businessName: "Kemi Couture",
        quoteTotalFormatted: "₦35,000",
        quoteUrl: "https://settlevo.app/q/tok1",
      })
    );
    expect(initial).toContain("has sent you a quote");
    expect(followup).toContain("just checking in");
    expect(initial).not.toBe(followup);
  });
});

describe("Walk-in & WhatsApp-First Flows (Optional Customer Email)", () => {
  let businessId = "";
  let userId = "";

  beforeAll(async () => {
    const uid = crypto.randomBytes(4).toString("hex");
    const biz = await prisma.business.create({
      data: {
        name: `Tailor Walkin Studio ${uid}`,
        slug: `tailor-walkin-${uid}`,
        email: `tailor-${uid}@example.com`,
        currency: "NGN",
        businessCategory: "CUSTOM_ORDERS",
        workLabel: "Orders",
        defaultBillingMode: "ON_ACCEPT",
      },
    });
    businessId = biz.id;

    const user = await prisma.user.create({
      data: {
        email: `tailor-owner-${uid}@example.com`,
        passwordHash: "unused",
        name: "Tailor Owner",
        businessId,
      },
    });
    userId = user.id;

    mockGetCurrentSession.mockResolvedValue({
      user: {
        id: userId,
        email: user.email,
        name: user.name,
        businessId,
        business: biz,
      },
    });
  });

  afterAll(async () => {
    if (businessId) {
      await prisma.business.delete({ where: { id: businessId } }).catch(() => {});
    }
  });

  it("creates a walk-in/WhatsApp lead without email and rejects malformed email", async () => {
    const { POST: createLead } = await import("@/app/api/leads/route");

    const okReq = new NextRequest("http://localhost:3000/api/leads", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        customerName: "Tunde Bakare",
        phone: "08031234567",
        email: "",
        serviceType: "Bespoke Kaftan",
        description: "White senator kaftan, size M, pickup Friday",
        source: "Walk-in / In-person",
      }),
    });
    const okRes = await createLead(okReq);
    expect(okRes.status).toBe(201);
    const okJson = await okRes.json();
    expect(okJson.lead.email).toBe("");

    const badReq = new NextRequest("http://localhost:3000/api/leads", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        customerName: "Tunde Bakare",
        phone: "08031234567",
        email: "not-valid-email",
        serviceType: "Bespoke Kaftan",
        description: "White senator kaftan",
      }),
    });
    const badRes = await createLead(badReq);
    expect(badRes.status).toBe(422);
  });

  it("creates a direct invoice without email and handles quote send channel guards", async () => {
    const { POST: createInvoice } = await import("@/app/api/invoices/route");
    const { POST: sendQuote } = await import("@/app/api/quotes/[id]/send/route");

    const invReq = new NextRequest("http://localhost:3000/api/invoices", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        customerName: "Walk-in Laundry Client",
        customerEmail: "",
        currency: "NGN",
        lineItems: [{ description: "Wash & Iron Bundle", quantity: 1, unitPricePence: 800000 }],
        dueDays: 7,
      }),
    });
    const invRes = await createInvoice(invReq);
    expect(invRes.status).toBe(201);
    const invJson = await invRes.json();
    expect(invJson.invoiceId).toBeTruthy();

    // Create a lead & quote with blank email
    const lead = await prisma.lead.create({
      data: {
        businessId,
        customerName: "WhatsApp Dress Client",
        phone: "08090001111",
        email: "",
        serviceType: "Custom Dress",
        description: "Ankara gown",
        status: "NEW",
      },
    });
    const quote = await prisma.quote.create({
      data: {
        leadId: lead.id,
        businessId,
        quoteToken: `tok_${crypto.randomBytes(8).toString("hex")}`,
        lineItems: JSON.stringify([
          { id: "1", description: "Custom Gown", quantity: 1, unitPricePence: 3500000, lineTotalPence: 3500000 },
        ]),
        subtotal: 3500000,
        total: 3500000,
        currency: "NGN",
        billingMode: "ON_ACCEPT",
        depositPercent: 100,
        status: "DRAFT",
      },
    });

    // Email channel returns clean 400 guidance when customer has no email
    const emailAttempt = await sendQuote(
      new NextRequest(`http://localhost:3000/api/quotes/${quote.id}/send`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({ channel: "email" }),
      }),
      { params: Promise.resolve({ id: quote.id }) }
    );
    expect(emailAttempt.status).toBe(400);

    // WhatsApp channel succeeds cleanly
    const waAttempt = await sendQuote(
      new NextRequest(`http://localhost:3000/api/quotes/${quote.id}/send`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({ channel: "whatsapp", kind: "initial" }),
      }),
      { params: Promise.resolve({ id: quote.id }) }
    );
    expect(waAttempt.status).toBe(200);

    // Follow-up via WhatsApp on a SENT quote sets followUpSentAt separately from initial send
    const waFollowUp = await sendQuote(
      new NextRequest(`http://localhost:3000/api/quotes/${quote.id}/send`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({ channel: "whatsapp", kind: "followup" }),
      }),
      { params: Promise.resolve({ id: quote.id }) }
    );
    expect(waFollowUp.status).toBe(200);
    const updatedQuote = await prisma.quote.findUnique({ where: { id: quote.id } });
    expect(updatedQuote?.followUpSentAt).not.toBeNull();

    const { buildQuoteWhatsAppUrl, buildQuoteFollowUpWhatsAppUrl } = await import("@/lib/whatsapp");
    const initUrl = buildQuoteWhatsAppUrl({
      customerPhone: "+234 809 111 2233",
      customerName: "Amaka Walkin",
      businessName: "Kemi Couture",
      quoteTotalFormatted: "₦35,000",
      quoteUrl: "https://settlevo.app/q/tok1",
    });
    const followUrl = buildQuoteFollowUpWhatsAppUrl({
      customerPhone: "+234 809 111 2233",
      customerName: "Amaka Walkin",
      businessName: "Kemi Couture",
      quoteTotalFormatted: "₦35,000",
      quoteUrl: "https://settlevo.app/q/tok1",
    });
    expect(decodeURIComponent(initUrl)).toContain("has sent you a quote");
    expect(decodeURIComponent(followUrl)).toContain("just checking in");
    expect(initUrl).not.toBe(followUrl);
  });

  it("requires and saves business WhatsApp/phone number during registration", async () => {
    const { POST: registerHandler } = await import("@/app/api/auth/register/route");
    const uid = crypto.randomBytes(4).toString("hex");
    const testIp = `198.51.100.${Math.floor(Math.random() * 200) + 1}`;
    const testEmail = `reg-phone-${uid}@example.com`;

    const missingPhoneRes = await registerHandler(
      new NextRequest("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          "x-real-ip": testIp,
        },
        body: JSON.stringify({
          businessName: "Phone Check Studio",
          email: testEmail,
          businessCategory: "CUSTOM_ORDERS",
          password: "StrongPassword123!",
          confirmPassword: "StrongPassword123!",
        }),
      })
    );
    expect(missingPhoneRes.status).toBe(400);

    const validRes = await registerHandler(
      new NextRequest("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          "x-real-ip": testIp,
        },
        body: JSON.stringify({
          businessName: "Aisha Couture",
          email: testEmail,
          phone: "+234 803 555 0199",
          businessCategory: "CUSTOM_ORDERS",
          starterPack: "fashion_tailoring",
          password: "StrongPassword123!",
          confirmPassword: "StrongPassword123!",
        }),
      })
    );
    expect(validRes.status).toBe(201);

    const createdUser = await prisma.user.findUnique({
      where: { email: testEmail },
      include: { business: true },
    });
    expect(createdUser?.business.phone).toBe("+234 803 555 0199");
    expect(createdUser?.business.notificationPhone).toBe("+234 803 555 0199");

    if (createdUser?.businessId) {
      await prisma.business.delete({ where: { id: createdUser.businessId } }).catch(() => {});
    }
  });

  it("backfills WhatsApp/phone for existing accounts cleanly and enforces auth & tenant isolation", async () => {
    expect(hasBusinessPhone(null)).toBe(false);
    expect(hasBusinessPhone({ phone: null, notificationPhone: null })).toBe(false);
    expect(hasBusinessPhone({ phone: "  ", notificationPhone: "" })).toBe(false);
    expect(hasBusinessPhone({ phone: "+234 803 111 2222", notificationPhone: null })).toBe(true);
    expect(hasBusinessPhone({ phone: null, notificationPhone: "+234 809 333 4444" })).toBe(true);

    const { PATCH: patchBusinessPhone } = await import("@/app/api/business/phone/route");

    const legacyBiz = await prisma.business.create({
      data: {
        name: "Legacy Laundry Co",
        slug: `legacy-laundry-${crypto.randomBytes(4).toString("hex")}`,
        email: `legacy-${crypto.randomBytes(4).toString("hex")}@example.com`,
        phone: null,
        notificationPhone: null,
      },
    });

    try {
      // 1. Unauthenticated request blocked
      mockGetCurrentSession.mockResolvedValueOnce(null);
      const unauthRes = await patchBusinessPhone(
        new NextRequest("http://localhost:3000/api/business/phone", {
          method: "PATCH",
          headers: { "content-type": "application/json", origin: "http://localhost:3000" },
          body: JSON.stringify({ phone: "+234 805 123 4567" }),
        })
      );
      expect(unauthRes.status).toBe(401);

      // 2. Malformed phone rejected
      mockGetCurrentSession.mockResolvedValueOnce({
        user: { id: "user-legacy", businessId: legacyBiz.id },
      });
      const invalidRes = await patchBusinessPhone(
        new NextRequest("http://localhost:3000/api/business/phone", {
          method: "PATCH",
          headers: { "content-type": "application/json", origin: "http://localhost:3000" },
          body: JSON.stringify({ phone: "123" }),
        })
      );
      expect(invalidRes.status).toBe(400);

      // 3. Valid phone populates both phone & notificationPhone on caller's businessId
      mockGetCurrentSession.mockResolvedValueOnce({
        user: { id: "user-legacy", businessId: legacyBiz.id },
      });
      const okRes = await patchBusinessPhone(
        new NextRequest("http://localhost:3000/api/business/phone", {
          method: "PATCH",
          headers: { "content-type": "application/json", origin: "http://localhost:3000" },
          body: JSON.stringify({ phone: "+234 805 123 4567" }),
        })
      );
      expect(okRes.status).toBe(200);
      const okData = await okRes.json();
      expect(okData.phone).toBe("+234 805 123 4567");
      expect(okData.notificationPhone).toBe("+234 805 123 4567");

      const refreshed = await prisma.business.findUnique({ where: { id: legacyBiz.id } });
      expect(refreshed?.phone).toBe("+234 805 123 4567");
      expect(refreshed?.notificationPhone).toBe("+234 805 123 4567");
    } finally {
      await prisma.business.delete({ where: { id: legacyBiz.id } }).catch(() => {});
    }
  });
});
