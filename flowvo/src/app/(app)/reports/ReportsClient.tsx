"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Briefcase,
  Download,
  FileText,
  Receipt,
  Users,
  Wallet,
} from "lucide-react";
import type { BusinessReportData, ReportPeriod } from "@/lib/business-reports";
import { formatAmount } from "@/lib/currency";
import { RevenueLineChart } from "./RevenueLineChart";

interface ReportsClientProps {
  weekly: BusinessReportData;
  monthly: BusinessReportData;
  businessName: string;
  workLabel: string;
}

export function ReportsClient({
  weekly,
  monthly,
  businessName,
  workLabel,
}: ReportsClientProps) {
  const [period, setPeriod] = useState<ReportPeriod>("weekly");
  const [viewMode, setViewMode] = useState<"simple" | "detailed">("simple");

  const report = period === "weekly" ? weekly : monthly;
  const currency = report.currency;

  function handleDownloadCsv() {
    const header = ["Invoice #", "Customer", "Phase", "Status", "Currency", "Amount", "Date"];
    const escapeCell = (val: string) => `"${String(val).replace(/"/g, '""')}"`;
    const lines = [
      header.join(","),
      ...report.csvRows.map((row) =>
        [
          row.invoiceNumber,
          row.customerName,
          row.paymentPhase,
          row.status,
          row.currency,
          row.amountFormatted,
          row.dateIso,
        ]
          .map(escapeCell)
          .join(",")
      ),
    ];

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${businessName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${period}-report.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Header + Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text)]">
            Business Reports
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            See how much you earned, what is still unpaid, and what sells best for {businessName}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Weekly / Monthly Switcher */}
          <div className="inline-flex p-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
            <button
              type="button"
              onClick={() => setPeriod("weekly")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                period === "weekly"
                  ? "bg-[var(--color-primary)] text-white shadow-2xs"
                  : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
              }`}
            >
              Weekly
            </button>
            <button
              type="button"
              onClick={() => setPeriod("monthly")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                period === "monthly"
                  ? "bg-[var(--color-primary)] text-white shadow-2xs"
                  : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
              }`}
            >
              Monthly
            </button>
          </div>

          {/* Simple / Detailed Mode */}
          <div className="inline-flex p-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
            <button
              type="button"
              onClick={() => setViewMode("simple")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === "simple"
                  ? "bg-[var(--color-primary-subtle)] text-[var(--color-primary)]"
                  : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
              }`}
            >
              Simple
            </button>
            <button
              type="button"
              onClick={() => setViewMode("detailed")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === "detailed"
                  ? "bg-[var(--color-primary-subtle)] text-[var(--color-primary)]"
                  : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
              }`}
            >
              Detailed
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)] text-xs font-semibold text-[var(--color-text)] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Simple Summary Cards (Always visible) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-2 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            <span>Paid ({report.currentPeriodLabel})</span>
            <Wallet className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold font-mono text-[var(--color-text)]">
            {formatAmount(report.currentCollected, currency)}
          </p>
          <div className="flex items-center gap-1 text-xs">
            {report.collectedChangePct !== null ? (
              <span
                className={`inline-flex items-center gap-0.5 font-semibold ${
                  report.collectedChangePct >= 0
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-amber-700 dark:text-amber-400"
                }`}
              >
                {report.collectedChangePct >= 0 ? (
                  <ArrowUpRight className="w-3.5 h-3.5" />
                ) : (
                  <ArrowDownRight className="w-3.5 h-3.5" />
                )}
                {Math.abs(report.collectedChangePct)}% vs {report.previousPeriodLabel.toLowerCase()}
              </span>
            ) : (
              <span className="text-[var(--color-text-muted)]">
                All-time paid: {formatAmount(report.allTimeCollected, currency)}
              </span>
            )}
          </div>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-2 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            <span>Waiting Payment</span>
            <Receipt className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-bold font-mono text-[var(--color-text)]">
            {formatAmount(report.waitingAmount, currency)}
          </p>
          <p className="text-xs text-[var(--color-text-secondary)]">
            {report.waitingCount} open {report.waitingCount === 1 ? "invoice" : "invoices"}
            {report.overdueCount > 0 ? ` (${report.overdueCount} overdue)` : ""}
          </p>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-2 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            <span>New Requests</span>
            <Users className="w-4 h-4 text-[var(--color-primary)]" />
          </div>
          <p className="text-2xl font-bold text-[var(--color-text)]">
            {report.currentRequestsCount}
          </p>
          <p className="text-xs text-[var(--color-text-secondary)]">
            {report.previousRequestsCount} in {report.previousPeriodLabel.toLowerCase()} ·{" "}
            {report.completedWorkCount} {workLabel.toLowerCase()} finished
          </p>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-2 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            <span>Quotes Accepted</span>
            <FileText className="w-4 h-4 text-[var(--color-primary)]" />
          </div>
          <p className="text-2xl font-bold text-[var(--color-text)]">
            {report.quoteAcceptanceRate}%
          </p>
          <p className="text-xs text-[var(--color-text-secondary)]">
            {report.quotesAcceptedCount} of {report.quotesSentCount} sent quotes agreed
          </p>
        </div>
      </div>

      {/* Trend Line Chart (Clean on both Simple and Detailed views) */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 sm:p-6 shadow-[var(--shadow-card)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[var(--color-text)] flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[var(--color-primary)]" />
              <span>
                {period === "weekly" ? "8-Week Money Trend" : "6-Month Money Trend"}
              </span>
            </h2>
            <p className="text-xs text-[var(--color-text-muted)]">
              Tap or hover any point on the chart to see exact paid vs quoted totals.
            </p>
          </div>
          <span className="text-xs font-semibold text-[var(--color-text-secondary)]">
            Total Paid Ever: {formatAmount(report.allTimeCollected, currency)}
          </span>
        </div>

        <RevenueLineChart series={report.series} currency={currency} />
      </div>

      {/* Detailed View Extras */}
      {viewMode === "detailed" ? (
        <div className="space-y-4">
          {/* Business Health Ratios */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-4 shadow-[var(--shadow-card)]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Collection Rate
              </p>
              <p className="text-xl font-bold text-[var(--color-text)] mt-1">
                {report.collectionRatePct}%
              </p>
              <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                Share of billed money already paid into your account
              </p>
            </div>

            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-4 shadow-[var(--shadow-card)]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Average Paid Sale
              </p>
              <p className="text-xl font-bold font-mono text-[var(--color-primary)] mt-1">
                {formatAmount(report.averageSaleAmount, currency)}
              </p>
              <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                Across {report.paidInvoiceCount} paid{" "}
                {report.paidInvoiceCount === 1 ? "invoice" : "invoices"}
              </p>
            </div>

            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-4 shadow-[var(--shadow-card)]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Repeat Buyers
              </p>
              <p className="text-xl font-bold text-[var(--color-text)] mt-1">
                {report.repeatCustomerCount}{" "}
                <span className="text-xs font-normal text-[var(--color-text-muted)]">
                  of {report.uniqueCustomerCount} customers
                </span>
              </p>
              <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                Customers who came back and paid 2 or more times
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Payment Methods Breakdown */}
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-4 shadow-[var(--shadow-card)]">
            <h2 className="text-sm font-bold text-[var(--color-text)]">
              How Customers Paid You
            </h2>
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-[var(--color-surface-muted)] border border-[var(--color-border)] flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[var(--color-text)]">
                    Online Checkout (Paystack / Card)
                  </p>
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {report.onlinePaidCount} paid {report.onlinePaidCount === 1 ? "invoice" : "invoices"}
                  </p>
                </div>
                <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400">
                  {formatAmount(report.onlinePaidAmount, currency)}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-[var(--color-surface-muted)] border border-[var(--color-border)] flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[var(--color-text)]">
                    Direct Bank Transfer / Manual
                  </p>
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {report.manualPaidCount} paid {report.manualPaidCount === 1 ? "invoice" : "invoices"}
                  </p>
                </div>
                <span className="font-mono text-sm font-bold text-[var(--color-text)]">
                  {formatAmount(report.manualPaidAmount, currency)}
                </span>
              </div>

              {report.overdueCount > 0 && (
                <div className="p-3.5 rounded-xl bg-red-50/80 dark:bg-red-950/30 border border-red-200 dark:border-red-900 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-red-800 dark:text-red-300">
                      Overdue Invoices Needing Follow-Up
                    </p>
                    <p className="text-[11px] text-red-700/80 dark:text-red-300/80">
                      {report.overdueCount} overdue •{" "}
                      <Link href="/invoices" className="underline font-semibold">
                        View unpaid invoices
                      </Link>
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold text-red-800 dark:text-red-300">
                    {formatAmount(report.overdueAmount, currency)}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Top Services & Items */}
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-4 shadow-[var(--shadow-card)]">
            <div className="flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-[var(--color-primary)]" />
              <h2 className="text-sm font-bold text-[var(--color-text)]">
                Top Paid Items &amp; Services
              </h2>
            </div>

            {report.topServices.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)] py-4">
                Once invoices are marked paid, your top-earning items and services will rank here automatically.
              </p>
            ) : (
              <div className="divide-y divide-[var(--color-border)]">
                {report.topServices.map((srv, idx) => (
                  <div
                    key={srv.name}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--color-text)] truncate">
                        {idx + 1}. {srv.name}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        Sold {srv.count} {srv.count === 1 ? "time" : "times"}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                      {srv.revenueFormatted}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Top Paying Customers */}
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-4 shadow-[var(--shadow-card)]">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--color-primary)]" />
              <h2 className="text-sm font-bold text-[var(--color-text)]">
                Top Paying Customers
              </h2>
            </div>

            {report.topCustomers.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)] py-4">
                Your highest-paying repeat customers will show up here once payments settle.
              </p>
            ) : (
              <div className="divide-y divide-[var(--color-border)]">
                {report.topCustomers.map((cust, idx) => (
                  <div
                    key={`${cust.name}-${cust.email}-${idx}`}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--color-text)] truncate">
                        {idx + 1}. {cust.name}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        {cust.paidCount} paid {cust.paidCount === 1 ? "invoice" : "invoices"}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                      {cust.revenueFormatted}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
          </div>
        </div>
      ) : (
        <div className="text-center">
          <button
            type="button"
            onClick={() => setViewMode("detailed")}
            className="text-xs font-semibold text-[var(--color-primary)] hover:underline cursor-pointer"
          >
            Want deeper details (payment methods, top items, overdue breakdown)? Switch to Detailed view →
          </button>
        </div>
      )}
    </div>
  );
}
