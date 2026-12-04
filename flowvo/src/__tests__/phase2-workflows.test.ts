import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { NextRequest } from "next/server";
import crypto from "crypto";
import { computeDepositSplit, computeQuoteTotals } from "@/lib/quote-pricing";
import {
  BUSINESS_CATEGORY_CONFIGS,
  getCategoryConfig,
  parseServicePresets,
  getWorkLabelSingular,
} from "@/lib/business-presets";
import { prisma } from "@/lib/prisma";

const mockGetCurrentSession = vi.fn();

vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return {
    ...actual,
    getCurrentSession: () => mockGetCurrentSession(),
  };
});

describe("Phase 2: Pricing Math & Business Category Presets", () => {
  it("computes subtotal, clamped discount, tax bps, delivery fee, and total deterministically", () => {
    const res = computeQuoteTotals({
      lineItems: [
        { description: "Crochet Cardigan", quantity: 2, unitPricePence: 2500000 },
        { description: "Gift Box", quantity: 1, unitPricePence: 250000 },
      ],
      discountPence: 250000,
      taxRateBps: 750,
      deliveryFeePence: 350000,
    });

    expect(res.subtotal).toBe(5250000);
    expect(res.discountPence).toBe(250000);
    expect(res.taxPence).toBe(375000);
    expect(res.deliveryFeePence).toBe(350000);
    expect(res.total).toBe(5725000);
  });

  it("clamps oversized discounts so total never becomes negative from discount", () => {
    const res = computeQuoteTotals({
      lineItems: [{ description: "Logo Design", quantity: 1, unitPricePence: 100000 }],
      discountPence: 999999999,
      taxRateBps: 750,
      deliveryFeePence: 0,
    });

    expect(res.subtotal).toBe(100000);
    expect(res.discountPence).toBe(100000);
    expect(res.taxPence).toBe(0);
    expect(res.total).toBe(0);
  });

  it("returns appropriate category defaults and falls back safely on invalid preset JSON", () => {
    expect(BUSINESS_CATEGORY_CONFIGS.CUSTOM_ORDERS.defaultWorkLabel).toBe("Orders");
    expect(BUSINESS_CATEGORY_CONFIGS.CUSTOM_ORDERS.defaultBillingMode).toBe("ON_ACCEPT");
    expect(getCategoryConfig("FREELANCE").defaultWorkLabel).toBe("Projects");
    expect(getCategoryConfig("UNKNOWN_TYPE").key).toBe("GENERAL");

    const fallback = parseServicePresets("{invalid-json", "CUSTOM_ORDERS");
    expect(fallback.length).toBeGreaterThan(0);
    expect(fallback[0].label).toContain("Custom Piece");

    const custom = parseServicePresets(
      JSON.stringify([{ id: "c1", label: "Braiding", description: "Knotless braids", unitPricePence: 2000000 }]),
      "GENERAL"
    );
    expect(custom).toHaveLength(1);
    expect(custom[0].unitPricePence).toBe(2000000);

    expect(getWorkLabelSingular("Orders")).toBe("Order");
    expect(getWorkLabelSingular("Projects")).toBe("Project");
    expect(getWorkLabelSingular("Orders & Jobs")).toBe("Order / Job");
  });
});

describe("Phase 2: API Workflows (Manual Lead, Draft Edit, Billing Mode Accept, Direct Invoice)", () => {
  let businessId: string;
  let userId: string;
  let sharedLeadId: string;

  beforeAll(async () => {
    const slug = `phase2-test-${crypto.randomBytes(4).toString("hex")}`;
    const business = await prisma.business.create({
      data: {
        name: "Yarn & Craft Studio",
        slug,
        email: `${slug}@example.com`,
        currency: "NGN",
        businessCategory: "CUSTOM_ORDERS",
        workLabel: "Orders",
        defaultBillingMode: "ON_ACCEPT",
      },
    });
    businessId = business.id;

    const [user, lead] = await Promise.all([
      prisma.user.create({
        data: {
          email: `owner-${slug}@example.com`,
          passwordHash: "hashed",
          businessId,
        },
      }),
      prisma.lead.create({
        data: {
          businessId,
          customerName: "Adaeze Nwosu",
          phone: "08090001111",
          email: "adaeze@example.com",
          serviceType: "Crochet Cardigan",
          description: "Chunky knit cream cardigan",
        },
      }),
    ]);
    userId = user.id;
    sharedLeadId = lead.id;

    mockGetCurrentSession.mockResolvedValue({
      user: {
        id: userId,
        email: user.email,
        businessId,
        business,
      },
    });
  }, 90000);

  afterAll(async () => {
    if (!businessId) return;
    await prisma.activityLog.deleteMany({ where: { businessId } });
    await prisma.invoice.deleteMany({ where: { businessId } });
    await prisma.job.deleteMany({ where: { businessId } });
    await prisma.quote.deleteMany({ where: { businessId } });
    await prisma.lead.deleteMany({ where: { businessId } });
    await prisma.user.deleteMany({ where: { businessId } });
    await prisma.business.deleteMany({ where: { id: businessId } });
  }, 90000);

  it("creates a manual lead via POST /api/leads", async () => {
    const { POST } = await import("@/app/api/leads/route");

    const req = new NextRequest("http://localhost:3000/api/leads", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        customerName: "Tolu Adeyemi",
        phone: "08031234567",
        email: "tolu@example.com",
        serviceType: "Custom Crochet Bucket Hat",
        description: "Olive green & cream stripes, medium size",
        source: "Instagram / DM",
      }),
    });

    const res = await POST(req);
    const data = await res.json();
    expect(res.status).toBe(201);
    expect(data.ok).toBe(true);
    expect(data.lead.customerName).toBe("Tolu Adeyemi");
    expect(data.lead.businessId).toBe(businessId);
  }, 90000);

  it("edits a DRAFT quote via PATCH /api/quotes/[id] and blocks editing once SENT", async () => {
    const { POST: createQuote } = await import("@/app/api/quotes/route");
    const { PATCH: patchQuote } = await import("@/app/api/quotes/[id]/route");

    const createReq = new NextRequest("http://localhost:3000/api/quotes", {
      method: "POST",
      headers: { "Content-Type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({
        leadId: sharedLeadId,
        currency: "NGN",
        lineItems: [{ description: "Crochet Cardigan", quantity: 1, unitPricePence: 2500000 }],
        deliveryFeePence: 200000,
        billingMode: "ON_ACCEPT",
      }),
    });

    const createRes = await createQuote(createReq);
    const created = await createRes.json();
    expect(createRes.status).toBe(201);
    expect(created.quoteId).toBeTruthy();
    const createdQuote = await prisma.quote.findUnique({ where: { id: created.quoteId } });
    expect(createdQuote?.total).toBe(2700000);

    const patchReq = new NextRequest(`http://localhost:3000/api/quotes/${created.quoteId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({
        lineItems: [{ description: "Crochet Cardigan + Scarf", quantity: 1, unitPricePence: 3000000 }],
        discountPence: 200000,
        taxRateBps: 500,
        deliveryFeePence: 300000,
        notes: "Ships in 5 days",
        billingMode: "ON_COMPLETE",
      }),
    });

    const patchRes = await patchQuote(patchReq, { params: Promise.resolve({ id: created.quoteId }) });
    const patched = await patchRes.json();
    expect(patchRes.status).toBe(200);
    expect(patched.quote.total).toBe(3240000);
    expect(patched.quote.billingMode).toBe("ON_COMPLETE");
    expect(patched.quote.notes).toBe("Ships in 5 days");

    await prisma.quote.update({ where: { id: created.quoteId }, data: { status: "SENT" } });

    const blockedRes = await patchQuote(patchReq, { params: Promise.resolve({ id: created.quoteId }) });
    expect(blockedRes.status).toBe(409);
  }, 90000);

  it("defers invoice creation when accepting an ON_COMPLETE quote", async () => {
    const { POST: acceptQuote } = await import("@/app/api/quotes/[id]/accept/route");

    const completeQuote = await prisma.quote.create({
      data: {
        leadId: sharedLeadId,
        businessId,
        quoteToken: crypto.randomBytes(16).toString("hex"),
        lineItems: JSON.stringify([
          { id: "1", description: "Styling", quantity: 1, unitPricePence: 5000000, lineTotalPence: 5000000 },
        ]),
        subtotal: 5000000,
        total: 5000000,
        billingMode: "ON_COMPLETE",
        status: "SENT",
      },
    });

    const req = new NextRequest(`http://localhost:3000/api/quotes/${completeQuote.quoteToken}/accept`, {
      method: "POST",
    });
    const res = await acceptQuote(req, { params: Promise.resolve({ id: completeQuote.quoteToken }) });
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.job).toBeTruthy();
    expect(data.invoice).toBeNull();
    expect(data.payment).toBeNull();
  }, 90000);

  it("issues upfront invoice immediately when accepting an ON_ACCEPT quote", async () => {
    const { POST: acceptQuote } = await import("@/app/api/quotes/[id]/accept/route");

    const acceptQuoteRecord = await prisma.quote.create({
      data: {
        leadId: sharedLeadId,
        businessId,
        quoteToken: crypto.randomBytes(16).toString("hex"),
        lineItems: JSON.stringify([
          { id: "1", description: "Custom Bag", quantity: 1, unitPricePence: 4000000, lineTotalPence: 4000000 },
        ]),
        subtotal: 4000000,
        discountPence: 500000,
        taxRateBps: 0,
        taxPence: 0,
        deliveryFeePence: 250000,
        total: 3750000,
        notes: "Ships in 7 days",
        billingMode: "ON_ACCEPT",
        status: "SENT",
      },
    });

    const req = new NextRequest(`http://localhost:3000/api/quotes/${acceptQuoteRecord.quoteToken}/accept`, {
      method: "POST",
    });
    const res = await acceptQuote(req, { params: Promise.resolve({ id: acceptQuoteRecord.quoteToken }) });
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.job).toBeTruthy();
    expect(data.invoice).toBeTruthy();
    expect(data.invoice.total).toBe(3750000);
    expect(data.invoice.deliveryFeePence).toBe(250000);
    expect(data.payment?.invoiceId).toBe(data.invoice.id);
  }, 90000);

  it("computes custom deposit splits (e.g. 80/20, 70/30, odd totals) with zero rounding loss", () => {
    const split80 = computeDepositSplit(5000000, 80);
    expect(split80).toEqual({
      depositPercent: 80,
      balancePercent: 20,
      depositAmount: 4000000,
      balanceAmount: 1000000,
    });

    const oddSplit = computeDepositSplit(10001, 70);
    expect(oddSplit.depositAmount + oddSplit.balanceAmount).toBe(10001);
  });

  it("rejects SPLIT quote creation when custom depositPercent is missing or invalid", async () => {
    const { POST: createQuote } = await import("@/app/api/quotes/route");
    const req = new NextRequest("http://localhost:3000/api/quotes", {
      method: "POST",
      headers: { "Content-Type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({
        leadId: sharedLeadId,
        currency: "NGN",
        lineItems: [{ description: "Custom Order", quantity: 1, unitPricePence: 1000000 }],
        billingMode: "SPLIT",
      }),
    });
    const res = await createQuote(req);
    expect(res.status).toBe(422);
  }, 90000);

  it("bills custom 80/20 split: creates 80% deposit invoice on accept and 20% balance invoice on completion", async () => {
    const { POST: createQuote } = await import("@/app/api/quotes/route");
    const { POST: acceptQuote } = await import("@/app/api/quotes/[id]/accept/route");
    const { PATCH: updateJob } = await import("@/app/api/jobs/[id]/route");

    const createReq = new NextRequest("http://localhost:3000/api/quotes", {
      method: "POST",
      headers: { "Content-Type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({
        leadId: sharedLeadId,
        currency: "NGN",
        lineItems: [{ description: "80/20 Split Crochet Package", quantity: 1, unitPricePence: 5000000 }],
        billingMode: "SPLIT",
        depositPercent: 80,
      }),
    });
    const createRes = await createQuote(createReq);
    const created = await createRes.json();
    expect(createRes.status).toBe(201);
    expect(created.quoteId).toBeTruthy();

    const savedQuote = await prisma.quote.findUnique({ where: { id: created.quoteId } });
    expect(savedQuote?.billingMode).toBe("SPLIT");
    expect(savedQuote?.depositPercent).toBe(80);

    await prisma.quote.update({
      where: { id: created.quoteId },
      data: { status: "SENT", sentAt: new Date() },
    });

    const acceptReq = new NextRequest(`http://localhost:3000/api/quotes/${created.quoteToken}/accept`, {
      method: "POST",
    });
    const acceptRes = await acceptQuote(acceptReq, {
      params: Promise.resolve({ id: created.quoteToken }),
    });
    const accepted = await acceptRes.json();
    expect(acceptRes.status).toBe(200);
    expect(accepted.invoice.paymentPhase).toBe("DEPOSIT");
    expect(accepted.invoice.total).toBe(4000000);
    expect(accepted.payment.total).toBe(4000000);

    const completeReq = new NextRequest(`http://localhost:3000/api/jobs/${accepted.job.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({ status: "COMPLETE" }),
    });
    const completeRes = await updateJob(completeReq, {
      params: Promise.resolve({ id: accepted.job.id }),
    });
    const completed = await completeRes.json();
    expect(completeRes.status).toBe(200);
    expect(completed.invoice.paymentPhase).toBe("BALANCE");
    expect(completed.invoice.total).toBe(1000000);

    const invoicesForQuote = await prisma.invoice.findMany({
      where: { quoteId: created.quoteId },
      orderBy: { createdAt: "asc" },
    });
    expect(invoicesForQuote.length).toBe(2);
    expect(invoicesForQuote.map((i) => i.paymentPhase)).toEqual(["DEPOSIT", "BALANCE"]);
  }, 90000);

  it("creates a direct invoice without a quote via POST /api/invoices", async () => {
    const { POST: createInvoice } = await import("@/app/api/invoices/route");

    const req = new NextRequest("http://localhost:3000/api/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({
        customerName: "Sadiq Bello",
        customerEmail: "sadiq@example.com",
        currency: "NGN",
        lineItems: [{ description: "Web Consultation", quantity: 2, unitPricePence: 1500000 }],
        discountPence: 0,
        taxRateBps: 750,
        deliveryFeePence: 0,
        notes: "Thanks for your booking",
        dueDays: 7,
      }),
    });

    const res = await createInvoice(req);
    const data = await res.json();
    expect(res.status).toBe(201);
    expect(data.ok).toBe(true);
    expect(data.invoice.quoteId).toBeNull();
    expect(data.invoice.subtotal).toBe(3000000);
    expect(data.invoice.taxPence).toBe(225000);
    expect(data.invoice.total).toBe(3225000);
    expect(data.invoice.status).toBe("DRAFT");
  }, 90000);
});
