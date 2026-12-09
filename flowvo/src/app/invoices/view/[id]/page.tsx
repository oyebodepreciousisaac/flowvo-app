import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getCanonicalOrigin } from "@/lib/security";
import { formatAmount } from "@/lib/currency";
import { parseBusinessBankDetails } from "@/lib/bank-details";
import {
  formatDisplayPaymentReference,
  getEffectiveInvoiceStatus,
  getInvoiceDocumentTypeLabel,
  getPublicInvoicePrintPath,
} from "@/lib/invoice";
import { formatAmountInWords, getSafeLogoSrc, hasUsableEmail } from "@/lib/invoice-format";
import { verifyAndConfirmInvoiceReturnPayment } from "@/lib/invoice-payment";
import { LineItem } from "@/lib/email-templates/quote-email";
import { StatusChip } from "@/components/ui/StatusChip";
import { CustomerInvoicePaymentCard } from "./CustomerInvoicePaymentCard";
import { Printer, Mail, Phone, MapPin, CheckCircle2, ShieldCheck } from "lucide-react";

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{
    paid?: string;
    canceled?: string;
    reference?: string;
    trxref?: string;
    session_id?: string;
  }>;
}

async function resolvePublicOrOwnerInvoice(tokenOrId: string) {
  let invoice = await prisma.invoice.findUnique({
    where: { invoiceToken: tokenOrId },
    include: {
      business: true,
      lead: true,
      job: true,
    },
  });

  if (!invoice) {
    const session = await getCurrentSession();
    if (session) {
      invoice = await prisma.invoice.findFirst({
        where: { id: tokenOrId, businessId: session.user.businessId },
        include: {
          business: true,
          lead: true,
          job: true,
        },
      });
    }
  }
  return invoice;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const invoice = await resolvePublicOrOwnerInvoice(id);

  if (!invoice) return { title: "Invoice — Settlevo" };

  const currency = (invoice.currency || invoice.business.currency || "NGN").toUpperCase();
  return {
    title: `Invoice ${invoice.invoiceNumber} from ${invoice.business.name} — ${formatAmount(invoice.total, currency)}`,
  };
}

export default async function PublicInvoiceViewPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const search = searchParams ? await searchParams : {};
  const isPaidReturn = search.paid === "true";

  const invoice = await resolvePublicOrOwnerInvoice(id);

  if (!invoice) {
    notFound();
  }

  // Verify gateway settlement server-side before marking paid (never trust ?paid=true alone)
  let effectiveStatus = invoice.status;
  let effectivePaidAt = invoice.paidAt;
  const origin = getCanonicalOrigin();

  if (isPaidReturn && invoice.status !== "PAID") {
    try {
      const verifyResult = await verifyAndConfirmInvoiceReturnPayment({
        invoiceId: invoice.id,
        reference: search.reference,
        trxref: search.trxref,
        sessionId: search.session_id,
        origin,
      });

      if (verifyResult.verified) {
        const refreshed = await prisma.invoice.findUnique({
          where: { id: invoice.id },
          select: { status: true, paidAt: true },
        });
        if (refreshed) {
          effectiveStatus = refreshed.status;
          effectivePaidAt = refreshed.paidAt;
        }
      }
    } catch {
      // Leave current invoice status unchanged if verification fails
    }
  }

  let lineItems: LineItem[] = [];
  try {
    lineItems = JSON.parse(invoice.lineItems);
  } catch {
    lineItems = [];
  }

  const currency = (invoice.currency || invoice.business.currency || "NGN").toUpperCase();
  const totalFormatted = formatAmount(invoice.total, currency);
  const subtotalFormatted = formatAmount(invoice.subtotal, currency);
  const amountInWords = formatAmountInWords(invoice.total, currency);
  const displayStatus = getEffectiveInvoiceStatus({
    status: effectiveStatus,
    dueDate: invoice.dueDate,
  });
  const isPaid = displayStatus === "PAID";
  const docLabel = getInvoiceDocumentTypeLabel({
    status: displayStatus,
    taxPence: invoice.taxPence,
    taxRateBps: invoice.taxRateBps,
  });
  const safeLogoSrc = getSafeLogoSrc(invoice.business.logoUrl);
  const displayPaymentRef = formatDisplayPaymentReference(invoice.paymentReference);
  const customerPhone = invoice.lead?.phone || invoice.job?.customerPhone || null;

  const issueDateFormatted = new Date(invoice.createdAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const dueDateFormatted = new Date(invoice.dueDate).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const paidAtFormatted = effectivePaidAt
    ? `${new Date(effectivePaidAt).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })} at ${new Date(effectivePaidAt).toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
      })}`
    : null;

  const bankDetails = parseBusinessBankDetails(invoice.business);

  return (
    <div className="min-h-screen bg-[var(--color-bg)] py-4 sm:py-8 md:py-12 px-3 sm:px-6 lg:px-8 text-[var(--color-text)]">
      <div className="max-w-[780px] w-full mx-auto space-y-3.5 sm:space-y-5">
        {/* Top Floating Helper Actions */}
        <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-text-secondary)]">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap min-w-0">
            <span className="font-semibold text-[var(--color-primary)]">Official {docLabel}</span>
            <span>•</span>
            <span className="font-mono font-semibold text-[var(--color-text)]">
              {invoice.invoiceNumber}
            </span>
            {invoice.paymentPhase === "DEPOSIT" && (
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200 border border-amber-200 dark:border-amber-800">
                Upfront Deposit
              </span>
            )}
            {invoice.paymentPhase === "BALANCE" && (
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200 border border-blue-200 dark:border-blue-800">
                Final Balance
              </span>
            )}
          </div>

          <Link
            href={getPublicInvoicePrintPath(invoice)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)] text-[var(--color-text)] font-medium transition-colors shadow-2xs shrink-0"
          >
            <Printer className="w-3.5 h-3.5 text-[var(--color-text-secondary)]" />
            <span className="sm:hidden">{isPaid ? "Receipt PDF" : "PDF"}</span>
            <span className="hidden sm:inline">{isPaid ? "Print Receipt / PDF" : "Print / PDF"}</span>
          </Link>
        </div>

        {/* Immediate Paid Receipt Confirmation Strip on Top (essential for mobile receipts) */}
        {isPaid && (
          <div className="rounded-[var(--radius-lg)] border border-emerald-400/70 bg-emerald-50/90 dark:bg-emerald-950/35 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-extrabold text-emerald-950 dark:text-emerald-100">
                  Paid in Full · {totalFormatted}
                </p>
                <p className="text-[11px] text-emerald-800 dark:text-emerald-300 truncate">
                  {paidAtFormatted ? `Confirmed ${paidAtFormatted}` : "Payment verified"}
                  {displayPaymentRef ? ` · Ref: ${displayPaymentRef}` : ""}
                </p>
              </div>
            </div>
            <Link
              href={getPublicInvoicePrintPath(invoice)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[var(--radius-md)] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Download PDF Receipt</span>
            </Link>
          </div>
        )}

        {/* Main Document Body */}
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] shadow-[var(--shadow-raised)] overflow-hidden">
          <div className="h-1.5 bg-[var(--color-primary)] w-full" />
          <div className="p-4 sm:p-6 md:p-9 space-y-5 sm:space-y-7">
          {/* Business & Invoice Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start gap-6 pb-6 border-b border-[var(--color-border)]">
            <div className="space-y-3">
              {/* Business Logo or Stylish Initial Icon */}
              {safeLogoSrc ? (
                <div className="mb-2">
                  <img
                    src={safeLogoSrc}
                    alt={invoice.business.name}
                    className="h-12 sm:h-14 w-auto max-w-[220px] object-contain"
                  />
                </div>
              ) : (
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[var(--color-primary-subtle)] text-[var(--color-primary)] font-bold text-lg mb-1 shadow-2xs">
                  {invoice.business.name.slice(0, 2).toUpperCase()}
                </div>
              )}

              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-text)]">
                  {invoice.business.name}
                </h1>
                <div className="mt-1 space-y-0.5 text-xs text-[var(--color-text-secondary)]">
                  {invoice.business.address && (
                    <p className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[var(--color-text-muted)] flex-shrink-0" />
                      <span>{invoice.business.address}</span>
                    </p>
                  )}
                  {invoice.business.email && (
                    <p className="flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-[var(--color-text-muted)] flex-shrink-0" />
                      <a href={`mailto:${invoice.business.email}`} className="hover:underline">
                        {invoice.business.email}
                      </a>
                    </p>
                  )}
                  {invoice.business.phone && (
                    <p className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-[var(--color-text-muted)] flex-shrink-0" />
                      <a href={`tel:${invoice.business.phone}`} className="hover:underline">
                        {invoice.business.phone}
                      </a>
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Invoice Meta */}
            <div className="sm:text-right space-y-2 w-full sm:w-auto">
              <div className="flex items-center sm:justify-end gap-2">
                <span className="text-base font-extrabold uppercase tracking-tight text-[var(--color-text)]">
                  {docLabel}
                </span>
                <StatusChip status={displayStatus} />
              </div>
              <div className="space-y-1 text-xs tabular-nums">
                <div className="font-mono text-sm font-bold text-[var(--color-text)]">
                  {invoice.invoiceNumber}
                </div>
                <div className="text-[var(--color-text-secondary)]">
                  Issued: {issueDateFormatted}
                </div>
                {isPaid && paidAtFormatted ? (
                  <div className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold sm:justify-end">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Paid: {paidAtFormatted}</span>
                  </div>
                ) : (
                  <div className="text-[var(--color-text-secondary)]">
                    Due: <span className="font-semibold text-[var(--color-text)]">{dueDateFormatted}</span>
                  </div>
                )}
                {isPaid && displayPaymentRef && (
                  <div className="text-[11px] font-mono text-[var(--color-text-muted)]">
                    Ref: {displayPaymentRef}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Billed To Customer Card */}
          <div className="p-4 rounded-[var(--radius-md)] bg-[var(--color-surface-muted)] border border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-0.5">
                Billed To
              </span>
              <span className="text-sm font-bold text-[var(--color-text)] block">
                {invoice.customerName}
              </span>
              {invoice.lead?.serviceType && (
                <span className="text-[11px] text-[var(--color-text-secondary)] block mt-0.5">
                  {invoice.lead.serviceType}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-[var(--color-text-secondary)] min-w-0">
              {hasUsableEmail(invoice.customerEmail) && (
                <span className="flex items-center gap-1 min-w-0">
                  <Mail className="w-3.5 h-3.5 text-[var(--color-text-muted)] shrink-0" />
                  <span className="break-all">{invoice.customerEmail}</span>
                </span>
              )}
              {customerPhone && (
                <span className="flex items-center gap-1 shrink-0">
                  <Phone className="w-3.5 h-3.5 text-[var(--color-text-muted)] shrink-0" />
                  <span>{customerPhone}</span>
                </span>
              )}
            </div>
          </div>

          {/* Itemized Line Items Table */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
              Itemized Breakdown
            </h2>

            {/* Desktop Table View */}
            <div className="hidden sm:block overflow-x-auto border border-[var(--color-border)] rounded-[var(--radius-md)]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#102c24] text-white text-[11px] font-bold uppercase tracking-wider">
                    <th className="py-2.5 px-3 text-center w-10">#</th>
                    <th className="py-2.5 pr-4">Description</th>
                    <th className="py-2.5 px-3 text-center">Qty</th>
                    <th className="py-2.5 px-3 text-right">Unit Rate</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)] text-xs tabular-nums">
                  {lineItems.map((item, idx) => (
                    <tr key={idx} className="even:bg-[var(--color-surface-muted)]/35 hover:bg-[var(--color-surface-muted)]/60 transition-colors">
                      <td className="py-3 px-3 text-center font-mono text-[11px] text-[var(--color-text-muted)]">
                        {String(idx + 1).padStart(2, "0")}
                      </td>
                      <td className="py-3 pr-4 font-medium text-[var(--color-text)]">
                        {item.description}
                      </td>
                      <td className="py-3 px-3 text-center text-[var(--color-text-secondary)]">
                        {item.quantity}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[var(--color-text-secondary)]">
                        {formatAmount(item.unitPricePence, currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-[var(--color-text)]">
                        {formatAmount(item.lineTotalPence, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Items View */}
            <div className="sm:hidden space-y-2.5">
              {lineItems.map((item, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-muted)]/40 flex justify-between items-start gap-3"
                >
                  <div className="space-y-1">
                    <div className="font-semibold text-xs text-[var(--color-text)]">
                      <span className="font-mono text-[11px] text-[var(--color-text-muted)] mr-1.5">
                        {String(idx + 1).padStart(2, "0")}.
                      </span>
                      {item.description}
                    </div>
                    <div className="text-[11px] text-[var(--color-text-muted)] font-mono">
                      {item.quantity} × {formatAmount(item.unitPricePence, currency)}
                    </div>
                  </div>
                  <div className="font-mono font-bold text-sm text-[var(--color-text)] text-right">
                    {formatAmount(item.lineTotalPence, currency)}
                  </div>
                </div>
              ))}
            </div>

            <p className="text-center text-[11px] italic text-[var(--color-text-muted)]">
              — end of itemized breakdown —
            </p>

            {/* Amount in Words + Financial Summary Box */}
            <div className="pt-3 border-t border-[var(--color-border)] flex flex-col md:flex-row justify-between items-stretch md:items-start gap-4 text-xs">
              <div className="flex-1 p-3 rounded-[var(--radius-md)] bg-[var(--color-primary-subtle)]/50 border border-[var(--color-border)]">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--color-primary)] mb-0.5">
                  Amount in Words
                </span>
                <p className="text-xs font-semibold text-[var(--color-text)] leading-relaxed">
                  {amountInWords}
                </p>
              </div>

              <div className="flex flex-col items-end gap-1.5 w-full md:w-[300px] shrink-0 tabular-nums">
              <div className="flex justify-between items-center w-full gap-4">
                <span className="text-[var(--color-text-secondary)]">Subtotal:</span>
                <span className="font-mono font-semibold text-[var(--color-text)]">
                  {subtotalFormatted}
                </span>
              </div>
              {invoice.discountPence > 0 && (
                <div className="flex justify-between items-center w-full gap-4 text-[var(--color-primary)]">
                  <span>Discount:</span>
                  <span className="font-mono font-semibold">
                    -{formatAmount(invoice.discountPence, currency)}
                  </span>
                </div>
              )}
              {invoice.taxPence > 0 && (
                <div className="flex justify-between items-center w-full gap-4">
                  <span className="text-[var(--color-text-secondary)]">
                    Tax ({(invoice.taxRateBps / 100).toFixed(invoice.taxRateBps % 100 === 0 ? 0 : 1)}%):
                  </span>
                  <span className="font-mono font-semibold text-[var(--color-text)]">
                    {formatAmount(invoice.taxPence, currency)}
                  </span>
                </div>
              )}
              {invoice.deliveryFeePence > 0 && (
                <div className="flex justify-between items-center w-full gap-4">
                  <span className="text-[var(--color-text-secondary)]">Delivery / Logistics Fee:</span>
                  <span className="font-mono font-semibold text-[var(--color-text)]">
                    {formatAmount(invoice.deliveryFeePence, currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-center w-full pt-2 border-t border-[var(--color-border)] text-sm sm:text-base font-extrabold gap-4">
                <span className="text-[var(--color-text)]">{isPaid ? "Total Paid:" : "Total Due:"}</span>
                <span className="font-mono text-[var(--color-primary)]">
                  {totalFormatted}
                </span>
              </div>
              </div>
            </div>
            {invoice.notes && (
              <div className="p-3 rounded-[var(--radius-md)] bg-[var(--color-surface-muted)] border border-[var(--color-border)] text-xs text-[var(--color-text-secondary)]">
                <span className="font-semibold text-[var(--color-text)] block mb-1">Terms &amp; Notes:</span>
                <p className="whitespace-pre-wrap">{invoice.notes}</p>
              </div>
            )}
          </div>

          {/* Payment & Checkout Section (The Core Receiver Experience) */}
          <div className="pt-2">
            <CustomerInvoicePaymentCard
              invoiceId={invoice.id}
              invoiceToken={invoice.invoiceToken}
              invoiceNumber={invoice.invoiceNumber}
              customerName={invoice.customerName}
              totalFormatted={totalFormatted}
              status={displayStatus}
              paidAtFormatted={paidAtFormatted}
              paymentReference={invoice.paymentReference}
              paymentLinkUrl={invoice.paymentLinkUrl}
              bankName={bankDetails.bankName}
              bankAccountNumber={bankDetails.accountNumber}
              bankAccountName={bankDetails.accountName}
              paymentDetailsNotes={bankDetails.notes}
              businessName={invoice.business.name}
              businessPhone={invoice.business.phone}
              businessNotificationPhone={invoice.business.notificationPhone}
            />
          </div>

          {/* Official Sign-Off Strip */}
          <div className="pt-4 border-t border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[var(--color-text-secondary)]">
              <ShieldCheck className="w-4 h-4 text-[var(--color-primary)] shrink-0" />
              <span>
                Issued officially by <strong className="text-[var(--color-text)]">{invoice.business.name}</strong>
              </span>
            </div>
            <div className="sm:text-right">
              <span className="font-serif italic text-sm text-[var(--color-text)] opacity-80 block">
                {invoice.business.name}
              </span>
              <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                Authorised Signatory
              </span>
            </div>
          </div>

          </div>
        </div>

        {/* Footer / Viral Growth Loop */}
        <div className="text-center text-xs text-[var(--color-text-muted)] py-4">
          <Link href="/" className="hover:text-[var(--color-primary)] transition-colors">
            Sent with <strong className="font-semibold text-[var(--color-text)]">Settlevo</strong> — Create clean invoices &amp; get paid faster →
          </Link>
        </div>

      </div>
    </div>
  );
}
