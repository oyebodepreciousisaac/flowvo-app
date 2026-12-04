import { describe, it, expect } from "vitest";
import { buildBusinessReport } from "@/lib/business-reports";

describe("Business Reports Aggregation", () => {
  const now = new Date("2026-12-04T12:00:00Z");

  it("computes accurate weekly revenue, waiting balance, quote acceptance rate, and top services", () => {
    const report = buildBusinessReport({
      period: "weekly",
      targetCurrency: "NGN",
      now,
      leads: [
        { id: "l1", serviceType: "Crochet Cardigan", createdAt: new Date("2026-12-03T10:00:00Z") },
        { id: "l2", serviceType: "Bucket Hat", createdAt: new Date("2026-11-22T10:00:00Z") },
      ],
      quotes: [
        {
          id: "q1",
          total: 5000000,
          currency: "NGN",
          status: "ACCEPTED",
          sentAt: new Date("2026-12-01T10:00:00Z"),
          acceptedAt: new Date("2026-12-02T10:00:00Z"),
          createdAt: new Date("2026-12-01T09:00:00Z"),
        },
        {
          id: "q2",
          total: 3000000,
          currency: "NGN",
          status: "SENT",
          sentAt: new Date("2026-11-24T10:00:00Z"),
          acceptedAt: null,
          createdAt: new Date("2026-11-24T09:00:00Z"),
        },
      ],
      jobs: [
        {
          id: "j1",
          status: "COMPLETE",
          completedAt: new Date("2026-12-03T15:00:00Z"),
          createdAt: new Date("2026-12-02T10:00:00Z"),
        },
      ],
      invoices: [
        {
          id: "inv1",
          invoiceNumber: "INV-001",
          customerName: "Ada Obi",
          lineItems: JSON.stringify([
            { description: "Crochet Cardigan", quantity: 1, lineTotalPence: 5000000 },
          ]),
          total: 5000000,
          currency: "NGN",
          paymentPhase: "FULL",
          status: "PAID",
          paymentReference: "SETTLEVO_inv1_123",
          gatewayPaymentId: "ps_123",
          paidAt: new Date("2026-12-03T16:00:00Z"),
          createdAt: new Date("2026-12-02T10:00:00Z"),
        },
        {
          id: "inv2",
          invoiceNumber: "INV-002",
          customerName: "Chidi Bello",
          lineItems: JSON.stringify([
            { description: "Bucket Hat", quantity: 2, lineTotalPence: 2000000 },
          ]),
          total: 2000000,
          currency: "NGN",
          paymentPhase: "DEPOSIT",
          status: "OVERDUE",
          paymentReference: null,
          gatewayPaymentId: null,
          paidAt: null,
          createdAt: new Date("2026-11-25T10:00:00Z"),
        },
      ],
    });

    expect(report.series).toHaveLength(8);
    expect(report.currentCollected).toBe(5000000);
    expect(report.allTimeCollected).toBe(5000000);
    expect(report.waitingAmount).toBe(2000000);
    expect(report.overdueCount).toBe(1);
    expect(report.currentRequestsCount).toBe(1);
    expect(report.previousRequestsCount).toBe(1);
    expect(report.quoteAcceptanceRate).toBe(50);
    expect(report.completedWorkCount).toBe(1);
    expect(report.onlinePaidAmount).toBe(5000000);
    expect(report.manualPaidAmount).toBe(0);
    expect(report.collectionRatePct).toBe(71); // 50k / 70k
    expect(report.averageSaleAmount).toBe(5000000);
    expect(report.uniqueCustomerCount).toBe(1);
    expect(report.repeatCustomerCount).toBe(0);
    expect(report.topCustomers[0]?.name).toBe("Ada Obi");
    expect(report.topServices[0]?.name).toBe("Crochet Cardigan");
  });

  it("builds a 6-month monthly series cleanly and strips split prefixes from top services", () => {
    const report = buildBusinessReport({
      period: "monthly",
      targetCurrency: "NGN",
      now,
      leads: [],
      quotes: [],
      jobs: [],
      invoices: [
        {
          id: "inv-dep",
          invoiceNumber: "INV-010",
          customerName: "Tunde",
          lineItems: JSON.stringify([
            { description: "Upfront Deposit (80% of ₦100,000.00) — Tailored Suit", quantity: 1, lineTotalPence: 8000000 },
          ]),
          total: 8000000,
          currency: "NGN",
          paymentPhase: "DEPOSIT",
          status: "PAID",
          paymentReference: null,
          gatewayPaymentId: null,
          paidAt: new Date("2026-12-01T12:00:00Z"),
          createdAt: new Date("2026-12-01T11:00:00Z"),
        },
      ],
    });

    expect(report.series).toHaveLength(6);
    expect(report.currentPeriodLabel).toBe("This month");
    expect(report.currentCollected).toBe(8000000);
    expect(report.manualPaidCount).toBe(1);
    expect(report.topServices[0]?.name).toBe("Tailored Suit");
  });

  it("computes quarterly revenue across 4 quarters with prior-quarter comparison", () => {
    const report = buildBusinessReport({
      period: "quarterly",
      targetCurrency: "NGN",
      now, // 2026-12-04 -> Q4 2026
      leads: [
        { id: "l1", serviceType: "Website", createdAt: "2026-10-15T10:00:00Z" },
        { id: "l2", serviceType: "Branding", createdAt: "2026-08-10T10:00:00Z" },
      ],
      quotes: [],
      jobs: [],
      invoices: [
        {
          id: "inv-q4",
          invoiceNumber: "INV-Q4",
          customerName: "Chidi",
          lineItems: "[]",
          total: 6000000,
          currency: "NGN",
          paymentPhase: "FULL",
          status: "PAID",
          paymentReference: "ps-q4",
          gatewayPaymentId: null,
          paidAt: "2026-11-10T10:00:00Z",
          createdAt: "2026-11-01T10:00:00Z",
        },
        {
          id: "inv-q3",
          invoiceNumber: "INV-Q3",
          customerName: "Chidi",
          lineItems: "[]",
          total: 4000000,
          currency: "NGN",
          paymentPhase: "FULL",
          status: "PAID",
          paymentReference: "ps-q3",
          gatewayPaymentId: null,
          paidAt: "2026-08-20T10:00:00Z",
          createdAt: "2026-08-19T10:00:00Z",
        },
      ],
    });

    expect(report.series).toHaveLength(4);
    expect(report.currentPeriodLabel).toBe("This quarter");
    expect(report.previousPeriodLabel).toBe("last quarter");
    expect(report.currentCollected).toBe(6000000);
    expect(report.previousCollected).toBe(4000000);
    expect(report.collectedChangePct).toBe(50);
    expect(report.repeatCustomerCount).toBe(1);
    expect(report.currentRequestsCount).toBe(1);
    expect(report.previousRequestsCount).toBe(1);
  });

  it("computes yearly revenue across 4 years with year-over-year change", () => {
    const report = buildBusinessReport({
      period: "yearly",
      targetCurrency: "NGN",
      now, // 2026
      leads: [],
      quotes: [],
      jobs: [],
      invoices: [
        {
          id: "inv-2026",
          invoiceNumber: "INV-26",
          customerName: "Sade",
          lineItems: "[]",
          total: 10000000,
          currency: "NGN",
          paymentPhase: "FULL",
          status: "PAID",
          paymentReference: null,
          gatewayPaymentId: null,
          paidAt: new Date("2026-06-15T12:00:00Z"),
          createdAt: new Date("2026-06-10T12:00:00Z"),
        },
        {
          id: "inv-2025",
          invoiceNumber: "INV-25",
          customerName: "Bola",
          lineItems: "[]",
          total: 5000000,
          currency: "NGN",
          paymentPhase: "FULL",
          status: "PAID",
          paymentReference: null,
          gatewayPaymentId: null,
          paidAt: new Date("2025-05-01T12:00:00Z"),
          createdAt: new Date("2025-04-28T12:00:00Z"),
        },
      ],
    });

    expect(report.series).toHaveLength(4);
    expect(report.currentPeriodLabel).toBe("2026");
    expect(report.previousPeriodLabel).toBe("2025");
    expect(report.currentCollected).toBe(10000000);
    expect(report.previousCollected).toBe(5000000);
    expect(report.collectedChangePct).toBe(100);
    expect(report.allTimeCollected).toBe(15000000);
  });

  it("supports custom date ranges with string timestamps and reversed start/end dates", () => {
    const report = buildBusinessReport({
      period: "custom",
      targetCurrency: "NGN",
      now,
      customStart: "2026-11-20", // passed in reversed order intentionally
      customEnd: "2026-11-01",
      leads: [
        { id: "l-in", serviceType: "Custom Dress", createdAt: "2026-11-10T10:00:00Z" },
        { id: "l-prev", serviceType: "Custom Dress", createdAt: "2026-10-20T10:00:00Z" },
      ],
      quotes: [],
      jobs: [
        {
          id: "j-in",
          status: "COMPLETE",
          completedAt: "2026-11-15T10:00:00Z",
          createdAt: "2026-11-02T10:00:00Z",
        },
      ],
      invoices: [
        {
          id: "inv-in",
          invoiceNumber: "INV-C1",
          customerName: "Kemi",
          lineItems: JSON.stringify([{ description: "Custom Dress", quantity: 1, lineTotalPence: 3000000 }]),
          total: 3000000,
          currency: "NGN",
          paymentPhase: "FULL",
          status: "PAID",
          paymentReference: "ps-c1",
          gatewayPaymentId: null,
          paidAt: "2026-11-12T10:00:00Z",
          createdAt: "2026-11-05T10:00:00Z",
        },
        {
          id: "inv-out",
          invoiceNumber: "INV-C2",
          customerName: "Other",
          lineItems: JSON.stringify([{ description: "Outside Range", quantity: 1, lineTotalPence: 9000000 }]),
          total: 9000000,
          currency: "NGN",
          paymentPhase: "FULL",
          status: "PAID",
          paymentReference: null,
          gatewayPaymentId: null,
          paidAt: "2026-12-02T10:00:00Z",
          createdAt: "2026-12-01T10:00:00Z",
        },
      ],
    });

    expect(report.period).toBe("custom");
    expect(report.currentCollected).toBe(3000000);
    expect(report.allTimeCollected).toBe(12000000);
    expect(report.paidInvoiceCount).toBe(1);
    expect(report.currentRequestsCount).toBe(1);
    expect(report.previousRequestsCount).toBe(1);
    expect(report.completedWorkCount).toBe(1);
    expect(report.topServices[0]?.name).toBe("Custom Dress");
    expect(report.series.length).toBeGreaterThanOrEqual(1);
  });
});
