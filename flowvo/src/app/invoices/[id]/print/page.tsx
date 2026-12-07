import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatAmount } from "@/lib/currency";
import { parseBusinessBankDetails } from "@/lib/bank-details";
import {
  formatDisplayPaymentReference,
  getEffectiveInvoiceStatus,
  getInvoiceDocumentTypeLabel,
  getPublicInvoicePath,
} from "@/lib/invoice";
import { getSafeHttpUrl, getSafeLogoSrc } from "@/lib/invoice-format";
import { LineItem } from "@/lib/email-templates/quote-email";
import { PrintControls } from "./PrintControls";
import { CheckCircle2, AlertCircle, Clock, ExternalLink } from "lucide-react";

interface PageProps {
  params: Promise<{ id: string }>;
}

const invoiceInclude = {
  business: true,
  lead: true,
  job: true,
} as const;

async function resolvePrintableInvoice(tokenOrId: string) {
  const tokenMatch = await prisma.invoice.findUnique({
    where: { invoiceToken: tokenOrId },
    include: invoiceInclude,
  });

  if (tokenMatch) {
    return { invoice: tokenMatch, viewerRole: "customer" as const };
  }

  const session = await getCurrentSession();
  if (session) {
    const ownerMatch = await prisma.invoice.findFirst({
      where: { id: tokenOrId, businessId: session.user.businessId },
      include: invoiceInclude,
    });
    if (ownerMatch) {
      return { invoice: ownerMatch, viewerRole: "owner" as const };
    }
  }

  return null;
}

function formatCompactUrlLabel(url: string): string {
  try {
    const parsed = new URL(url);
    const shortPath =
      parsed.pathname.length > 24 ? `${parsed.pathname.slice(0, 24)}…` : parsed.pathname;
    return `${parsed.host}${shortPath === "/" ? "" : shortPath}`;
  } catch {
    return url;
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const resolved = await resolvePrintableInvoice(id);

  if (!resolved) {
    return { title: "Printable Invoice — Settlevo" };
  }

  const { invoice } = resolved;
  const docLabel = getInvoiceDocumentTypeLabel({
    status: invoice.status,
    taxPence: invoice.taxPence,
    taxRateBps: invoice.taxRateBps,
  });

  return {
    title: `${docLabel} ${invoice.invoiceNumber} — ${invoice.customerName}`,
  };
}

export default async function PrintableInvoicePage({ params }: PageProps) {
  const { id } = await params;
  const resolved = await resolvePrintableInvoice(id);

  if (!resolved) {
    notFound();
  }

  const { invoice, viewerRole } = resolved;

  let lineItems: LineItem[] = [];
  try {
    lineItems = JSON.parse(invoice.lineItems);
  } catch {
    lineItems = [];
  }

  const currency = (invoice.currency || invoice.business.currency || "NGN").toUpperCase();
  const effectiveStatus = getEffectiveInvoiceStatus(invoice);
  const isPaid = effectiveStatus === "PAID";
  const docLabel = getInvoiceDocumentTypeLabel({
    status: effectiveStatus,
    taxPence: invoice.taxPence,
    taxRateBps: invoice.taxRateBps,
  });

  const backHref =
    viewerRole === "owner" ? `/invoices/${invoice.id}` : getPublicInvoicePath(invoice);

  const formattedIssueDate = new Date(invoice.createdAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const formattedDueDate = new Date(invoice.dueDate).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const formattedPaidDate = invoice.paidAt
    ? new Date(invoice.paidAt).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

  const totalFormatted = formatAmount(invoice.total, currency);
  const subtotalFormatted = formatAmount(invoice.subtotal, currency);
  const hasModifiers =
    invoice.discountPence > 0 || invoice.taxPence > 0 || invoice.deliveryFeePence > 0;

  const bankDetails = parseBusinessBankDetails(invoice.business);
  const safeLogoSrc = getSafeLogoSrc(invoice.business.logoUrl);
  const safePaymentLinkUrl = getSafeHttpUrl(invoice.paymentLinkUrl);
  const displayPaymentRef = formatDisplayPaymentReference(invoice.paymentReference);
  const customerPhone = invoice.lead?.phone || invoice.job?.customerPhone || null;

  const contactItems = [invoice.business.email, invoice.business.phone].filter(Boolean);

  return (
    <div className="min-h-screen bg-[#f3f4f6] text-[#111827] print:min-h-0 print:bg-white print:text-black">
      <PrintControls
        backHref={backHref}
        invoiceNumber={invoice.invoiceNumber}
        documentLabel={docLabel}
      />

      {/* Single-Page A4 Executive Sheet */}
      <main className="max-w-[820px] mx-auto my-5 print:my-0 print:max-w-none bg-white rounded-lg border border-gray-200 shadow-sm print:rounded-none print:border-0 print:shadow-none overflow-hidden">
        <div className="h-1.5 bg-[#1e7a6a] w-full" />

        <div className="px-6 py-5 sm:px-8 sm:py-6 print:px-0 print:py-4">
          {/* Header: Business Brand & Invoice Meta */}
          <header className="flex flex-col sm:flex-row print:flex-row justify-between items-start gap-4 pb-4 border-b border-gray-200">
            <div className="min-w-0">
              {safeLogoSrc && (
                <img
                  src={safeLogoSrc}
                  alt={invoice.business.name}
                  className="h-9 w-auto max-w-[160px] object-contain mb-2"
                />
              )}
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-gray-950">
                {invoice.business.name}
              </h1>
              {invoice.business.address && (
                <p className="text-[11px] text-gray-500 mt-0.5 whitespace-pre-line leading-snug max-w-sm">
                  {invoice.business.address}
                </p>
              )}
              {contactItems.length > 0 && (
                <p className="text-[11px] text-gray-500 mt-0.5">
                  {contactItems.join("  ·  ")}
                </p>
              )}
            </div>

            <div className="sm:text-right print:text-right shrink-0 w-full sm:w-auto print:w-auto">
              <div className="flex items-center sm:justify-end print:justify-end gap-2">
                <span className="text-lg sm:text-xl font-extrabold uppercase tracking-tight text-gray-950">
                  {docLabel}
                </span>
                {isPaid ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-emerald-100 text-emerald-800 border border-emerald-200">
                    <CheckCircle2 className="w-3 h-3" />
                    Paid
                  </span>
                ) : effectiveStatus === "OVERDUE" ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-rose-100 text-rose-800 border border-rose-200">
                    <AlertCircle className="w-3 h-3" />
                    Overdue
                  </span>
                ) : effectiveStatus === "DRAFT" ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-gray-100 text-gray-700 border border-gray-200">
                    Draft
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-amber-100 text-amber-800 border border-amber-200">
                    <Clock className="w-3 h-3" />
                    Due
                  </span>
                )}
              </div>

              <div className="font-mono text-sm font-bold text-gray-900 mt-0.5">
                {invoice.invoiceNumber}
              </div>

              <div className="mt-1.5 text-[11px] text-gray-600 space-y-0.5 tabular-nums">
                <p>
                  <span className="text-gray-400">Issued:</span>{" "}
                  <span className="font-medium text-gray-800">{formattedIssueDate}</span>
                </p>
                {isPaid && formattedPaidDate ? (
                  <p className="text-emerald-700 font-semibold">
                    <span>Paid on:</span> <span>{formattedPaidDate}</span>
                  </p>
                ) : (
                  <p>
                    <span className="text-gray-400">Due Date:</span>{" "}
                    <span className="font-semibold text-gray-900">{formattedDueDate}</span>
                  </p>
                )}
              </div>
            </div>
          </header>

          {/* Customer & Amount Summary */}
          <section className="py-3.5 border-b border-gray-200 grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 items-start">
            <div className="min-w-0">
              <h2 className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                Billed To
              </h2>
              <p className="text-sm font-bold text-gray-950 truncate">{invoice.customerName}</p>
              <div className="text-[11px] text-gray-600 mt-0.5 space-y-0.5">
                {invoice.customerEmail && <p className="break-all">{invoice.customerEmail}</p>}
                {customerPhone && <p>{customerPhone}</p>}
                {invoice.lead?.serviceType && (
                  <p className="text-gray-500">Service: {invoice.lead.serviceType}</p>
                )}
              </div>
            </div>

            <div className="sm:text-right print:text-right">
              <h2 className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                {isPaid ? "Amount Paid" : "Amount Due"}
              </h2>
              <p className="text-xl font-extrabold font-mono tracking-tight text-gray-950 tabular-nums">
                {totalFormatted}
              </p>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Currency: <span className="font-semibold text-gray-700">{currency}</span>
                {isPaid && displayPaymentRef ? (
                  <>
                    {" "}
                    · Ref:{" "}
                    <span className="font-mono font-semibold text-gray-800">
                      {displayPaymentRef}
                    </span>
                  </>
                ) : null}
              </p>
            </div>
          </section>

          {/* Itemized Table */}
          <section className="py-3.5">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-900 text-[10px] font-bold uppercase tracking-wider text-gray-500">
                  <th className="py-2 pr-3">Description</th>
                  <th className="py-2 px-2 text-center w-14">Qty</th>
                  <th className="py-2 px-3 text-right w-28">Unit Price</th>
                  <th className="py-2 pl-3 text-right w-28">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 tabular-nums">
                {lineItems.map((item, idx) => (
                  <tr key={item.id || idx} className="print-avoid-break">
                    <td className="py-2 pr-3 font-medium text-gray-900 break-words">
                      {item.description}
                    </td>
                    <td className="py-2 px-2 text-center text-gray-600">{item.quantity}</td>
                    <td className="py-2 px-3 text-right font-mono text-gray-600 whitespace-nowrap">
                      {formatAmount(item.unitPricePence, currency)}
                    </td>
                    <td className="py-2 pl-3 text-right font-mono font-semibold text-gray-900 whitespace-nowrap">
                      {formatAmount(item.lineTotalPence, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Compact Totals Block */}
            <div className="mt-2.5 pt-2.5 border-t border-gray-200 flex justify-end print-avoid-break">
              <div className="w-full sm:w-64 print:w-64 space-y-1 text-xs tabular-nums">
                {hasModifiers && (
                  <div className="flex justify-between text-gray-600">
                    <span>Subtotal</span>
                    <span className="font-mono font-medium text-gray-900">
                      {subtotalFormatted}
                    </span>
                  </div>
                )}
                {invoice.discountPence > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span className="font-mono font-medium">
                      -{formatAmount(invoice.discountPence, currency)}
                    </span>
                  </div>
                )}
                {invoice.taxPence > 0 && (
                  <div className="flex justify-between text-gray-600">
                    <span>
                      Tax ({(invoice.taxRateBps / 100).toFixed(invoice.taxRateBps % 100 === 0 ? 0 : 1)}%)
                    </span>
                    <span className="font-mono text-gray-900">
                      {formatAmount(invoice.taxPence, currency)}
                    </span>
                  </div>
                )}
                {invoice.deliveryFeePence > 0 && (
                  <div className="flex justify-between text-gray-600">
                    <span>Delivery / Logistics</span>
                    <span className="font-mono text-gray-900">
                      {formatAmount(invoice.deliveryFeePence, currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between items-baseline pt-1.5 mt-1 border-t-2 border-gray-900 text-sm font-extrabold text-gray-950">
                  <span>{isPaid ? "Total Paid" : "Total Due"}</span>
                  <span className="font-mono text-[#1e7a6a]">{totalFormatted}</span>
                </div>
              </div>
            </div>

            {invoice.notes && (
              <div className="mt-3 px-3 py-2 rounded bg-gray-50 border border-gray-200 text-[11px] text-gray-600 print-avoid-break">
                <span className="font-semibold text-gray-800 mr-1.5">Notes:</span>
                <span className="whitespace-pre-wrap">{invoice.notes}</span>
              </div>
            )}
          </section>

          {/* Payment Instructions (Unpaid) or Settled Confirmation (Paid) */}
          <section className="mt-2 pt-3.5 border-t border-gray-200 print-avoid-break">
            {isPaid ? (
              <div className="flex flex-col sm:flex-row print:flex-row sm:items-center print:items-center justify-between gap-2 px-3.5 py-2.5 rounded-md bg-emerald-50 border border-emerald-200 text-xs">
                <div className="flex items-center gap-2 text-emerald-900 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Payment received in full
                    {formattedPaidDate ? ` on ${formattedPaidDate}` : ""}.
                  </span>
                </div>
                <div className="text-[11px] font-mono text-emerald-800 sm:text-right print:text-right">
                  {displayPaymentRef ? `Receipt Ref: ${displayPaymentRef}` : totalFormatted}
                </div>
              </div>
            ) : bankDetails.hasDetails || safePaymentLinkUrl ? (
              <div
                className={`grid gap-3 text-[11px] ${
                  bankDetails.hasDetails && safePaymentLinkUrl
                    ? "grid-cols-1 sm:grid-cols-2 print:grid-cols-2"
                    : "grid-cols-1"
                }`}
              >
                {bankDetails.hasDetails && (
                  <div className="p-3 rounded-md bg-gray-50 border border-gray-200 space-y-1.5">
                    <h3 className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                      Bank Transfer
                    </h3>
                    {bankDetails.accountNumber && (
                      <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-gray-700">
                        <span className="text-gray-400">Bank</span>
                        <span className="font-semibold text-gray-900">
                          {bankDetails.bankName || "Settlement Bank"}
                        </span>
                        <span className="text-gray-400">Account No.</span>
                        <span className="font-mono font-bold text-[#1e7a6a]">
                          {bankDetails.accountNumber}
                        </span>
                        {bankDetails.accountName && (
                          <>
                            <span className="text-gray-400">Account Name</span>
                            <span className="font-medium text-gray-900">
                              {bankDetails.accountName}
                            </span>
                          </>
                        )}
                        <span className="text-gray-400">Reference</span>
                        <span className="font-mono font-semibold text-gray-900">
                          {invoice.invoiceNumber}
                        </span>
                      </div>
                    )}
                    {bankDetails.notes && (
                      <p className="text-gray-600 whitespace-pre-wrap break-words leading-snug pt-0.5">
                        {bankDetails.notes}
                      </p>
                    )}
                  </div>
                )}

                {safePaymentLinkUrl && (
                  <div className="p-3 rounded-md bg-gray-50 border border-gray-200 flex flex-col justify-between gap-2">
                    <div>
                      <h3 className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                        Pay Online
                      </h3>
                      <p className="text-gray-600 mt-1">
                        Instant settlement via Card, Bank Transfer, or USSD.
                      </p>
                    </div>
                    <div className="space-y-1">
                      <a
                        href={safePaymentLinkUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#1e7a6a] text-white font-semibold text-[11px] no-underline"
                      >
                        <span>Pay {totalFormatted} Online</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <p className="font-mono text-[10px] text-gray-500 truncate">
                        {formatCompactUrlLabel(safePaymentLinkUrl)}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-gray-500">
                For payment instructions, please contact{" "}
                <span className="font-medium text-gray-800">{invoice.business.name}</span>
                {invoice.business.email ? ` (${invoice.business.email})` : ""}.
              </p>
            )}
          </section>

          {/* Minimal 1-Line Footer */}
          <footer className="mt-4 pt-2.5 border-t border-gray-200 flex flex-wrap items-center justify-between gap-2 text-[10px] text-gray-400 print-avoid-break">
            <span>
              Thank you for your business
              {invoice.business.email ? ` · Questions? ${invoice.business.email}` : ""}
            </span>
            <span className="font-medium text-gray-500">Powered by Settlevo</span>
          </footer>
        </div>
      </main>
    </div>
  );
}
