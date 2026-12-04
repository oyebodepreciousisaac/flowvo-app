import { describe, it, expect } from "vitest";
import { buildBusinessReport } from "@/lib/business-reports";

describe("Weekly & Monthly Business Reports Aggregation", () => {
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
});
