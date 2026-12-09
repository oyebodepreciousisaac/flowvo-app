import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatAmount, calculateMultiCurrencyTotals } from "@/lib/currency";
import { parseServicePresets } from "@/lib/business-presets";
import { parseBusinessBankDetails } from "@/lib/bank-details";
import {
  AlertTriangle,
  AlertCircle,
  FileText,
  Clock,
  Sparkles,
  CheckCircle2,
  Briefcase,
  ArrowRight,
  Wallet,
  Circle,
} from "lucide-react";
import { DashboardQuickActions } from "./DashboardQuickActions";
import { NewLeadModal } from "@/app/(app)/leads/NewLeadModal";
import { MissingPhoneBanner } from "@/components/onboarding/MissingPhoneBanner";
import { hasBusinessPhone } from "@/lib/phone";

export const metadata: Metadata = {
  title: "Dashboard — Settlevo",
};

export default async function DashboardPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const business = session.user.business;
  const businessId = session.user.businessId;
  const businessCurrency = (business?.currency || "NGN").toUpperCase();
  const workLabel = business?.workLabel || "Orders & Jobs";
  const presets = parseServicePresets(business?.servicePresets, business?.businessCategory);

  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [
    overdueInvoices,
    deliveryFailures,
    draftInvoices,
    stalledQuotes,
    newLeads,
    unpaidInvoices,
    paidThisMonthInvoices,
    openQuotes,
    activeJobsCount,
    activeLeadsCount,
    totalLeadsCount,
    totalQuotesCount,
    totalInvoicesCount,
  ] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        businessId,
        OR: [
          { status: "OVERDUE" },
          { status: "SENT", dueDate: { lt: now } },
        ],
      },
      orderBy: { dueDate: "asc" },
    }),
    prisma.invoice.findMany({
      where: { businessId, emailDeliveryStatus: "BOUNCED" },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.invoice.findMany({
      where: { businessId, status: "DRAFT" },
      orderBy: { createdAt: "desc" },
    }),
    prisma.quote.findMany({
      where: {
        businessId,
        status: "SENT",
        sentAt: { lt: sevenDaysAgo },
      },
      include: { lead: true },
      orderBy: { sentAt: "asc" },
    }),
    prisma.lead.findMany({
      where: { businessId, status: "NEW" },
      orderBy: { createdAt: "desc" },
    }),
    prisma.invoice.findMany({
      where: { businessId, status: { in: ["DRAFT", "SENT", "OVERDUE"] } },
      select: { total: true, currency: true },
    }),
    prisma.invoice.findMany({
      where: {
        businessId,
        status: "PAID",
        OR: [
          { paidAt: { gte: startOfMonth } },
          { paidAt: null, updatedAt: { gte: startOfMonth } },
        ],
      },
      select: { total: true, currency: true },
    }),
    prisma.quote.findMany({
      where: { businessId, status: { in: ["DRAFT", "SENT"] } },
      select: { total: true, currency: true },
    }),
    prisma.job.count({
      where: { businessId, status: { in: ["SCHEDULED", "IN_PROGRESS"] } },
    }),
    prisma.lead.count({
      where: { businessId, status: { in: ["NEW", "CONTACTED", "QUOTED"] } },
    }),
    prisma.lead.count({ where: { businessId } }),
    prisma.quote.count({ where: { businessId } }),
    prisma.invoice.count({ where: { businessId } }),
  ]);

  const unpaidTotals = calculateMultiCurrencyTotals(unpaidInvoices, businessCurrency);
  const paidMonthTotals = calculateMultiCurrencyTotals(paidThisMonthInvoices, businessCurrency);
  const openQuoteTotals = calculateMultiCurrencyTotals(openQuotes, businessCurrency);

  // 3-Step Setup Checklist (hides automatically once all 3 real setup milestones are verified)
  const parsedBank = parseBusinessBankDetails(business || {});
  const hasVerifiedBankAccount = Boolean(
    business?.bankAccountNumber?.trim() || parsedBank.accountNumber
  );
  const hasDirectPayouts = Boolean(business?.paystackSubaccountCode?.trim());
  const hasCustomGateway = Boolean(
    business?.paymentsEnabled &&
      (business?.paystackSecretKey || business?.stripeSecretKey)
  );
  const hasPaymentSetup = hasDirectPayouts || hasVerifiedBankAccount || hasCustomGateway;
  const hasBrandingSetup = Boolean(business?.logoUrl?.trim());
  const hasFirstWorkflow =
    totalLeadsCount > 0 || totalQuotesCount > 0 || totalInvoicesCount > 0;
  const setupCompletedCount =
    (hasPaymentSetup ? 1 : 0) + (hasBrandingSetup ? 1 : 0) + (hasFirstWorkflow ? 1 : 0);
  const setupProgressPct = Math.round((setupCompletedCount / 3) * 100);
  const showSetupChecklist = setupCompletedCount < 3;

  // Build unified action item list ordered strictly by severity
  interface ActionItem {
    id: string;
    severity: "danger" | "warning" | "info";
    category: string;
    title: string;
    description: string;
    actionLabel: string;
    actionHref: string;
  }

  const actionItems: ActionItem[] = [];

  for (const inv of overdueInvoices) {
    const daysOverdue = Math.max(
      1,
      Math.floor((now.getTime() - new Date(inv.dueDate).getTime()) / (1000 * 60 * 60 * 24))
    );
    actionItems.push({
      id: `overdue-${inv.id}`,
      severity: "danger",
      category: "Overdue Invoice",
      title: `Invoice ${inv.invoiceNumber} for ${inv.customerName} is ${daysOverdue} ${daysOverdue === 1 ? "day" : "days"} overdue`,
      description: `Payment of ${formatAmount(inv.total, inv.currency || businessCurrency)} was due on ${new Date(inv.dueDate).toLocaleDateString("en-GB")}.`,
      actionLabel: "Follow up",
      actionHref: `/invoices/${inv.id}`,
    });
  }

  for (const failure of deliveryFailures) {
    if (!actionItems.some((item) => item.actionHref === `/invoices/${failure.id}`)) {
      actionItems.push({
        id: `bounce-${failure.id}`,
        severity: "danger",
        category: "Email Bounced",
        title: `Email could not reach ${failure.customerName}`,
        description: `${failure.customerEmail} rejected the invoice email. Try WhatsApp or update their email.`,
        actionLabel: "Open invoice",
        actionHref: `/invoices/${failure.id}`,
      });
    }
  }

  for (const draft of draftInvoices) {
    actionItems.push({
      id: `draft-${draft.id}`,
      severity: "warning",
      category: "Draft Invoice",
      title: `Invoice draft ready for ${draft.customerName}`,
      description: `Draft for ${formatAmount(draft.total, draft.currency || businessCurrency)} is ready to review and send.`,
      actionLabel: "Review & send",
      actionHref: `/invoices/${draft.id}`,
    });
  }

  for (const quote of stalledQuotes) {
    const daysSince = Math.floor(
      (now.getTime() - (quote.sentAt ? new Date(quote.sentAt).getTime() : now.getTime())) /
        (1000 * 60 * 60 * 24)
    );
    actionItems.push({
      id: `stalled-quote-${quote.id}`,
      severity: "warning",
      category: "Pending Quote",
      title: `${quote.lead.customerName}'s quote sent ${daysSince} days ago`,
      description: `Amount: ${formatAmount(quote.total, quote.currency || businessCurrency)}. Send a quick reminder on WhatsApp or email.`,
      actionLabel: "View quote",
      actionHref: `/quotes/${quote.id}`,
    });
  }

  for (const lead of newLeads) {
    actionItems.push({
      id: `lead-${lead.id}`,
      severity: "info",
      category: "New Request",
      title: `${lead.customerName} requested ${lead.serviceType}`,
      description: `Received ${new Date(lead.createdAt).toLocaleDateString("en-GB")}. Review and send a quote.`,
      actionLabel: "Prepare quote",
      actionHref: `/leads/${lead.id}`,
    });
  }

  const showMissingPhoneBanner = Boolean(business && !hasBusinessPhone(business));

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Top Header + Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text)]">
            Overview
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Track what you&apos;re owed, collect payments faster, and see what needs attention.
          </p>
        </div>
        <DashboardQuickActions businessSlug={business?.slug || ""} presets={presets} />
      </div>

      {/* Backfill prompt for older accounts missing WhatsApp/phone */}
      {showMissingPhoneBanner && (
        <MissingPhoneBanner businessName={business?.name} />
      )}

      {/* 3-Step Setup Checklist (auto-hides once finished) */}
      {showSetupChecklist && (
        <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-5 shadow-[var(--shadow-card)] space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[var(--color-text)]">
                Finish setting up {business?.name || "your workspace"}
              </h2>
              <p className="text-xs text-[var(--color-text-secondary)]">
                {setupCompletedCount} of 3 quick launch steps completed
              </p>
            </div>
            <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-full bg-[var(--color-primary-subtle)] text-[var(--color-primary)]">
              {setupCompletedCount}/3
            </span>
          </div>

          {/* Progress bar */}
          <div className="h-1.5 w-full rounded-full bg-[var(--color-surface-muted)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-300"
              style={{ width: `${Math.max(8, setupProgressPct)}%` }}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <Link
              href="/settings/payments"
              className={`flex items-start justify-between gap-2.5 p-3.5 rounded-[var(--radius-md)] border text-xs transition-colors ${
                hasPaymentSetup
                  ? "border-emerald-200 dark:border-emerald-800/50 bg-[var(--color-success-bg)]/50 text-[var(--color-text-secondary)]"
                  : "border-[var(--color-border)] hover:border-[var(--color-primary)] bg-[var(--color-bg)]"
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                {hasPaymentSetup ? (
                  <CheckCircle2 className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-4 h-4 text-[var(--color-text-muted)] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--color-text)]">
                    1. Link bank &amp; payouts
                  </div>
                  <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5 leading-snug">
                    {hasDirectPayouts
                      ? "Direct Paystack bank payouts active"
                      : hasCustomGateway
                      ? "Online payment gateway active"
                      : hasVerifiedBankAccount
                      ? "Bank saved (activate Paystack for cards)"
                      : "Add bank details for direct payouts"}
                  </div>
                </div>
              </div>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                  hasPaymentSetup
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
                    : "bg-[var(--color-surface-muted)] text-[var(--color-text-muted)]"
                }`}
              >
                {hasPaymentSetup ? "Done" : "Setup"}
              </span>
            </Link>

            <Link
              href="/settings/profile#logo"
              className={`flex items-start justify-between gap-2.5 p-3.5 rounded-[var(--radius-md)] border text-xs transition-colors ${
                hasBrandingSetup
                  ? "border-emerald-200 dark:border-emerald-800/50 bg-[var(--color-success-bg)]/50 text-[var(--color-text-secondary)]"
                  : "border-[var(--color-border)] hover:border-[var(--color-primary)] bg-[var(--color-bg)]"
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                {hasBrandingSetup ? (
                  <CheckCircle2 className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-4 h-4 text-[var(--color-text-muted)] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--color-text)]">
                    2. Add your business logo
                  </div>
                  <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5 leading-snug">
                    {hasBrandingSetup
                      ? "Logo live on quotes & invoices"
                      : "Brand every invoice & receipt"}
                  </div>
                </div>
              </div>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                  hasBrandingSetup
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
                    : "bg-[var(--color-surface-muted)] text-[var(--color-text-muted)]"
                }`}
              >
                {hasBrandingSetup ? "Done" : "Upload"}
              </span>
            </Link>

            <Link
              href="/leads"
              className={`flex items-start justify-between gap-2.5 p-3.5 rounded-[var(--radius-md)] border text-xs transition-colors ${
                hasFirstWorkflow
                  ? "border-emerald-200 dark:border-emerald-800/50 bg-[var(--color-success-bg)]/50 text-[var(--color-text-secondary)]"
                  : "border-[var(--color-border)] hover:border-[var(--color-primary)] bg-[var(--color-bg)]"
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                {hasFirstWorkflow ? (
                  <CheckCircle2 className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-4 h-4 text-[var(--color-text-muted)] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--color-text)]">
                    3. Log or receive a request
                  </div>
                  <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5 leading-snug">
                    {hasFirstWorkflow
                      ? "First customer flow active"
                      : "Add a walk-in or share link"}
                  </div>
                </div>
              </div>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                  hasFirstWorkflow
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
                    : "bg-[var(--color-surface-muted)] text-[var(--color-text-muted)]"
                }`}
              >
                {hasFirstWorkflow ? "Done" : "Start"}
              </span>
            </Link>
          </div>
        </div>
      )}

      {/* Money-First KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Link
          href="/invoices"
          className="group block bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-4 shadow-[var(--shadow-card)] hover:border-[var(--color-border-focus)] transition-all min-w-0"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5 gap-1">
            <span className="truncate">Unpaid / Owed</span>
            <Clock className="w-4 h-4 text-[var(--color-warning)] shrink-0" />
          </div>
          <div className="font-mono text-lg sm:text-2xl font-bold text-[var(--color-text)] truncate">
            {formatAmount(unpaidTotals.convertedTotal, businessCurrency)}
          </div>
          <div className="text-[11px] text-[var(--color-text-muted)] mt-1 truncate">
            {unpaidInvoices.length} unpaid {unpaidInvoices.length === 1 ? "invoice" : "invoices"}
          </div>
        </Link>

        <Link
          href="/invoices"
          className="group block bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-4 shadow-[var(--shadow-card)] hover:border-[var(--color-border-focus)] transition-all min-w-0"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5 gap-1">
            <span className="truncate">Paid This Month</span>
            <Wallet className="w-4 h-4 text-[var(--color-primary)] shrink-0" />
          </div>
          <div className="font-mono text-lg sm:text-2xl font-bold text-[var(--color-primary)] truncate">
            {formatAmount(paidMonthTotals.convertedTotal, businessCurrency)}
          </div>
          <div className="text-[11px] text-[var(--color-text-muted)] mt-1 truncate">
            {paidThisMonthInvoices.length} settled {paidThisMonthInvoices.length === 1 ? "payment" : "payments"}
          </div>
        </Link>

        <Link
          href="/quotes"
          className="group block bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-4 shadow-[var(--shadow-card)] hover:border-[var(--color-border-focus)] transition-all min-w-0"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5 gap-1">
            <span className="truncate">Open Quotes</span>
            <FileText className="w-4 h-4 text-[var(--color-text-muted)] group-hover:text-[var(--color-primary)] transition-colors shrink-0" />
          </div>
          <div className="font-mono text-lg sm:text-2xl font-bold text-[var(--color-text)] truncate">
            {formatAmount(openQuoteTotals.convertedTotal, businessCurrency)}
          </div>
          <div className="text-[11px] text-[var(--color-text-muted)] mt-1 truncate">
            {openQuotes.length} awaiting reply
          </div>
        </Link>

        <Link
          href="/jobs"
          className="group block bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-4 shadow-[var(--shadow-card)] hover:border-[var(--color-border-focus)] transition-all min-w-0"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5 gap-1">
            <span className="truncate">Active {workLabel}</span>
            <Briefcase className="w-4 h-4 text-[var(--color-text-muted)] group-hover:text-[var(--color-primary)] transition-colors shrink-0" />
          </div>
          <div className="font-mono text-lg sm:text-2xl font-bold text-[var(--color-text)]">
            {activeJobsCount}
          </div>
          <div className="text-[11px] text-[var(--color-text-muted)] mt-1 truncate">
            {activeLeadsCount} open {activeLeadsCount === 1 ? "request" : "requests"}
          </div>
        </Link>
      </div>

      {/* Subtle Report Link */}
      <div className="flex justify-end -mt-2">
        <Link
          href="/reports"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-primary)] hover:underline"
        >
          <span>See weekly &amp; monthly reports &amp; charts</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Action Strip: Urgent Items Ordered by Severity */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--color-text)]">
            Next up
          </h2>
          {actionItems.length > 0 && (
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[var(--color-surface-muted)] text-[var(--color-text-secondary)]">
              {actionItems.length} {actionItems.length === 1 ? "item" : "items"}
            </span>
          )}
        </div>

        {actionItems.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 sm:p-10 text-center shadow-[var(--shadow-card)] max-w-lg mx-auto">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[var(--color-primary-subtle)] text-[var(--color-primary)] mb-3">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-[var(--color-text)] mb-1.5">
              All caught up
            </h3>
            <p className="text-xs sm:text-sm text-[var(--color-text-secondary)] max-w-md mx-auto mb-5">
              Nothing urgent is waiting right now. Ready to log a customer request or send an invoice?
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
              <NewLeadModal triggerLabel="Add a Request" redirectOnSuccess={true} presets={presets} />
              <Link
                href="/invoices/new"
                className="inline-flex items-center justify-center gap-1.5 px-4 h-10 bg-[var(--color-surface-muted)] hover:bg-[var(--color-border)] text-[var(--color-text)] rounded-[var(--radius-md)] text-xs font-semibold transition-colors border border-[var(--color-border)]"
              >
                <span>Create Direct Invoice</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {actionItems.map((item) => {
              const isDanger = item.severity === "danger";
              const isWarning = item.severity === "warning";

              const borderClass = isDanger
                ? "border-l-4 border-l-[var(--color-error)] bg-[var(--color-surface)]"
                : isWarning
                ? "border-l-4 border-l-[var(--color-warning)] bg-[var(--color-surface)]"
                : "border-l-4 border-l-[var(--color-primary)] bg-[var(--color-surface)]";

              const icon = isDanger ? (
                <AlertCircle className="w-4 h-4 text-[var(--color-error)] flex-shrink-0 mt-0.5" />
              ) : isWarning ? (
                <AlertTriangle className="w-4 h-4 text-[var(--color-warning)] flex-shrink-0 mt-0.5" />
              ) : (
                <Sparkles className="w-4 h-4 text-[var(--color-primary)] flex-shrink-0 mt-0.5" />
              );

              return (
                <div
                  key={item.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-[var(--radius-md)] border border-[var(--color-border)] ${borderClass} shadow-[var(--shadow-card)] transition-shadow hover:shadow-md`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {icon}
                    <div className="space-y-0.5 min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block">
                        {item.category}
                      </span>
                      <h4 className="text-sm font-bold text-[var(--color-text)] truncate">
                        {item.title}
                      </h4>
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        {item.description}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--color-border)] flex-shrink-0">
                    <Link
                      href={item.actionHref}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1 px-3.5 py-2 text-xs font-semibold rounded-[var(--radius-md)] bg-[var(--color-surface-muted)] hover:bg-[var(--color-border)] text-[var(--color-text)] transition-colors border border-[var(--color-border)]"
                    >
                      <span>{item.actionLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
