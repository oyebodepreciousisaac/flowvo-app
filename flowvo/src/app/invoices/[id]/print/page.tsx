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
import { formatAmountInWords, getSafeHttpUrl, getSafeLogoSrc } from "@/lib/invoice-format";
import { buildQrSvgData } from "@/lib/qr-svg";
import { LineItem } from "@/lib/email-templates/quote-email";
import { PrintControls } from "./PrintControls";
import { CheckCircle2, AlertCircle, Clock, ExternalLink, ShieldCheck } from "lucide-react";

interface PageProps {
  params: Promise<{ id: string }>;
}

const invoiceInclude = {
  business: true,
  lead: true,
  job: true,
  quote: {
    select: {
      id: true,
    },
  },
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
      parsed.pathname.length > 26 ? `${parsed.pathname.slice(0, 26)}…` : parsed.pathname;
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
  const amountInWords = formatAmountInWords(invoice.total, currency);
  const hasModifiers =
    invoice.discountPence > 0 || invoice.taxPence > 0 || invoice.deliveryFeePence > 0;

  const bankDetails = parseBusinessBankDetails(invoice.business);
  const safeLogoSrc = getSafeLogoSrc(invoice.business.logoUrl);
  const safePaymentLinkUrl = getSafeHttpUrl(invoice.paymentLinkUrl);
  const paymentQr = !isPaid && safePaymentLinkUrl ? buildQrSvgData(safePaymentLinkUrl) : null;
  const displayPaymentRef = formatDisplayPaymentReference(invoice.paymentReference);
  const customerPhone = invoice.lead?.phone || invoice.job?.customerPhone || null;
  const projectOrService = invoice.lead?.serviceType || invoice.job?.description || null;
  const contactItems = [invoice.business.phone, invoice.business.email].filter(Boolean);
  const isCompactTable = lineItems.length > 7;

  return (
    <div className="min-h-screen bg-[#eef2f1] text-[#111827] print:min-h-0 print:bg-white print:text-black">
      <PrintControls
        backHref={backHref}
        invoiceNumber={invoice.invoiceNumber}
        documentLabel={docLabel}
      />

      {/* Single-Page Full-Height A4 Executive Sheet */}
      <main className="max-w-[794px] mx-auto my-4 print:my-0 print:max-w-none bg-white rounded-xl border border-gray-200 shadow-sm print:rounded-none print:border-0 print:shadow-none overflow-hidden flex flex-col sm:min-h-[1045px] print:min-h-[279mm]">
        {/* Executive Brand Banner */}
        <header className="shrink-0 bg-[#102c24] text-white px-4 sm:px-6 py-4 print:px-5 print:py-3.5 border-b-[3px] border-[#22a089]">
          <div className="flex flex-col sm:flex-row print:flex-row justify-between items-start gap-4">
            <div className="min-w-0 flex items-start gap-3">
              {safeLogoSrc ? (
                <div className="bg-white rounded-lg p-1.5 shadow-2xs shrink-0">
                  <img
                    src={safeLogoSrc}
                    alt={invoice.business.name}
                    className="h-10 w-auto max-w-[120px] object-contain"
                  />
                </div>
              ) : (
                <div className="w-11 h-11 rounded-lg bg-[#1d4d3f] border border-[#2f7560] text-[#7be0cc] font-extrabold text-sm flex items-center justify-center shrink-0">
                  {invoice.business.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-white leading-tight">
                  {invoice.business.name}
                </h1>
                {invoice.business.address && (
                  <p className="text-[11px] text-emerald-100/85 mt-0.5 whitespace-pre-line leading-snug max-w-sm">
                    {invoice.business.address}
                  </p>
                )}
                {contactItems.length > 0 && (
                  <p className="text-[11px] text-emerald-100/90 mt-0.5 font-medium">
                    {contactItems.join("  ·  ")}
                  </p>
                )}
              </div>
            </div>

            <div className="sm:text-right print:text-right shrink-0 w-full sm:w-auto print:w-auto">
              <div className="flex items-center sm:justify-end print:justify-end gap-1.5 flex-wrap">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded bg-white/15 border border-white/25 text-xs font-extrabold uppercase tracking-wider text-white">
                  {isPaid ? "Official Receipt" : docLabel}
                </span>
                {invoice.paymentPhase === "DEPOSIT" && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide bg-amber-400/20 text-amber-200 border border-amber-300/40">
                    Deposit
                  </span>
                )}
                {invoice.paymentPhase === "BALANCE" && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide bg-sky-400/20 text-sky-200 border border-sky-300/40">
                    Final Balance
                  </span>
                )}
                {isPaid ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide bg-emerald-400 text-[#0b251d]">
                    <CheckCircle2 className="w-3 h-3" />
                    Paid
                  </span>
                ) : effectiveStatus === "OVERDUE" ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide bg-rose-500 text-white">
                    <AlertCircle className="w-3 h-3" />
                    Overdue
                  </span>
                ) : effectiveStatus === "DRAFT" ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide bg-white/20 text-white">
                    Draft
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide bg-amber-300 text-[#332200]">
                    <Clock className="w-3 h-3" />
                    Unpaid
                  </span>
                )}
              </div>

              <div className="font-mono text-base font-extrabold text-white mt-1 tracking-tight">
                {invoice.invoiceNumber}
              </div>
              {invoice.quote?.id && (
                <div className="text-[10px] font-mono text-emerald-100/80">
                  Quote Ref: QT-{invoice.quote.id.slice(-6).toUpperCase()}
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="flex-1 flex flex-col px-4 py-3.5 sm:px-6 print:px-5 print:py-3 gap-3">
          {/* Structured Metadata Strip: Billed To | Timeline | Summary */}
          <section className="grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-3 p-3 rounded-lg bg-[#f6f9f8] border border-[#dce7e3] print-avoid-break">
            <div className="min-w-0">
              <h2 className="text-[9px] font-bold uppercase tracking-wider text-[#1e7a6a] mb-0.5">
                Billed To
              </h2>
              <p className="text-xs font-bold text-gray-950 truncate">{invoice.customerName}</p>
              <div className="text-[10.5px] text-gray-600 mt-0.5 space-y-0.5 leading-snug">
                {customerPhone && <p className="font-medium text-gray-800">{customerPhone}</p>}
                {invoice.customerEmail && <p className="break-all">{invoice.customerEmail}</p>}
                {projectOrService && (
                  <p className="text-gray-500 truncate">Service: {projectOrService}</p>
                )}
              </div>
            </div>

            <div className="min-w-0 sm:border-l sm:pl-3 print:border-l print:pl-3 border-[#dce7e3] space-y-1 text-[10.5px] tabular-nums">
              <h2 className="text-[9px] font-bold uppercase tracking-wider text-[#1e7a6a]">
                Document Details
              </h2>
              <div className="flex justify-between gap-2">
                <span className="text-gray-500">Issue Date</span>
                <span className="font-semibold text-gray-900">{formattedIssueDate}</span>
              </div>
              {isPaid && formattedPaidDate ? (
                <div className="flex justify-between gap-2 text-emerald-700 font-semibold">
                  <span>Paid Date</span>
                  <span>{formattedPaidDate}</span>
                </div>
              ) : (
                <div className="flex justify-between gap-2">
                  <span className="text-gray-500">Due Date</span>
                  <span className="font-bold text-gray-950">{formattedDueDate}</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-gray-500">Currency</span>
                <span className="font-mono font-semibold text-gray-800">{currency}</span>
              </div>
            </div>

            <div className="sm:text-right print:text-right sm:border-l sm:pl-3 print:border-l print:pl-3 border-[#dce7e3] flex flex-col justify-center">
              <h2 className="text-[9px] font-bold uppercase tracking-wider text-[#1e7a6a]">
                {isPaid ? "Total Paid" : "Amount Due"}
              </h2>
              <p className="text-lg font-extrabold font-mono tracking-tight text-[#102c24] tabular-nums leading-tight mt-0.5">
                {totalFormatted}
              </p>
              {isPaid && displayPaymentRef ? (
                <p className="text-[10px] font-mono text-emerald-700 font-semibold mt-0.5 truncate">
                  Receipt Ref: {displayPaymentRef}
                </p>
              ) : (
                <p className="text-[10px] text-gray-500 mt-0.5">
                  {lineItems.length} item{lineItems.length === 1 ? "" : "s"}
                </p>
              )}
            </div>
          </section>

          {/* Itemized Breakdown: Mobile Cards (screen only) + Full-Height A4 Table (sm+ & print) */}
          <section className="flex-1 flex flex-col min-h-0">
            <div className="sm:hidden print:hidden space-y-2">
              <div className="px-3 py-1.5 rounded-md bg-[#102c24] text-white text-[10px] font-bold uppercase tracking-wider flex items-center justify-between">
                <span>Itemized Breakdown</span>
                <span>{lineItems.length} item{lineItems.length === 1 ? "" : "s"}</span>
              </div>
              {lineItems.map((item, idx) => (
                <div
                  key={item.id || idx}
                  className="p-2.5 rounded-lg border border-gray-200 bg-[#f9fbfa] flex items-start justify-between gap-2.5 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-semibold text-gray-950 break-words leading-snug">
                      <span className="font-mono text-[10px] text-gray-400 mr-1.5">
                        {String(idx + 1).padStart(2, "0")}.
                      </span>
                      {item.description}
                    </p>
                    <p className="font-mono text-[11px] text-gray-500">
                      {item.quantity} × {formatAmount(item.unitPricePence, currency)}
                    </p>
                  </div>
                  <div className="font-mono font-bold text-gray-950 whitespace-nowrap shrink-0">
                    {formatAmount(item.lineTotalPence, currency)}
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden sm:flex print:flex flex-1 flex-col justify-between rounded-lg border border-gray-200 overflow-hidden bg-white relative">
              <table className="w-full text-left border-collapse text-[11px] relative z-10">
                <thead>
                  <tr className="bg-[#102c24] text-white text-[9.5px] font-bold uppercase tracking-wider">
                    <th className="py-2 px-2.5 text-center w-8">#</th>
                    <th className="py-2 pr-3">Description of Goods / Services</th>
                    <th className="py-2 px-2 text-center w-12">Qty</th>
                    <th className="py-2 px-2.5 text-right w-24">Unit Rate</th>
                    <th className="py-2 px-3 text-right w-28">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 tabular-nums">
                  {lineItems.map((item, idx) => (
                    <tr key={item.id || idx} className="print-avoid-break even:bg-[#f9fbfa]">
                      <td
                        className={`${
                          isCompactTable ? "py-1.5" : "py-2.5"
                        } px-2.5 text-center font-mono text-[10px] text-gray-400`}
                      >
                        {String(idx + 1).padStart(2, "0")}
                      </td>
                      <td
                        className={`${
                          isCompactTable ? "py-1.5" : "py-2.5"
                        } pr-3 font-medium text-gray-900 break-words leading-snug`}
                      >
                        {item.description}
                      </td>
                      <td
                        className={`${
                          isCompactTable ? "py-1.5" : "py-2.5"
                        } px-2 text-center font-medium text-gray-700`}
                      >
                        {item.quantity}
                      </td>
                      <td
                        className={`${
                          isCompactTable ? "py-1.5" : "py-2.5"
                        } px-2.5 text-right font-mono text-gray-600 whitespace-nowrap`}
                      >
                        {formatAmount(item.unitPricePence, currency)}
                      </td>
                      <td
                        className={`${
                          isCompactTable ? "py-1.5" : "py-2.5"
                        } px-3 text-right font-mono font-bold text-gray-950 whitespace-nowrap`}
                      >
                        {formatAmount(item.lineTotalPence, currency)}
                      </td>
                    </tr>
                  ))}
                  {/* Subtle ruled filler rows when few items so A4 ledger frame looks intentional */}
                  {Array.from({ length: Math.max(0, 7 - lineItems.length) }).map((_, emptyIdx) => (
                    <tr key={`filler-${emptyIdx}`} aria-hidden="true" className="h-7 bg-white">
                      <td className="border-r border-gray-100/80">&nbsp;</td>
                      <td className="border-r border-gray-100/80">&nbsp;</td>
                      <td className="border-r border-gray-100/80">&nbsp;</td>
                      <td className="border-r border-gray-100/80">&nbsp;</td>
                      <td>&nbsp;</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="mt-auto px-3 py-2 border-t border-gray-100 bg-[#fafcfb] flex items-center justify-between text-[9.5px] text-gray-400">
                <span className="italic tracking-wide">— end of itemized breakdown —</span>
                <span className="font-mono uppercase tracking-wider">
                  {lineItems.length} line item{lineItems.length === 1 ? "" : "s"}
                </span>
              </div>
            </div>
            <p className="sm:hidden print:hidden text-center text-[9.5px] italic text-gray-400 tracking-wide mt-1">
              — end of itemized breakdown —
            </p>
          </section>

          {/* Bottom Anchored Executive Summary, Settlement, Signatory & Footer */}
          <div className="mt-auto space-y-3 shrink-0">

          {/* Amount in Words + Notes (Left) & Totals Summary (Right) */}
          <section className="grid grid-cols-1 sm:grid-cols-[1fr_256px] print:grid-cols-[1fr_240px] gap-3 items-start print-avoid-break">
            <div className="space-y-2 min-w-0">
              <div className="px-3 py-2 rounded-lg bg-[#f4f8f6] border border-[#d7e8e2]">
                <span className="block text-[9px] font-bold uppercase tracking-wider text-[#1e7a6a]">
                  Amount in Words
                </span>
                <p className="text-[11px] font-semibold text-gray-900 leading-snug mt-0.5">
                  {amountInWords}
                </p>
              </div>

              {invoice.notes && (
                <div className="px-3 py-1.5 rounded-lg bg-gray-50 border border-gray-200 text-[10.5px] text-gray-600 leading-snug">
                  <span className="font-bold text-gray-800 mr-1">Terms &amp; Notes:</span>
                  <span className="whitespace-pre-wrap">{invoice.notes}</span>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-gray-200 overflow-hidden text-[11px] tabular-nums">
              <div className="px-3 py-2 space-y-1 bg-white">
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
                      VAT / Tax (
                      {(invoice.taxRateBps / 100).toFixed(invoice.taxRateBps % 100 === 0 ? 0 : 1)}%)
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
              </div>
              <div className="px-3 py-2 bg-[#102c24] text-white flex justify-between items-center font-extrabold text-xs">
                <span>{isPaid ? "TOTAL PAID" : "TOTAL DUE"}</span>
                <span className="font-mono text-sm tracking-tight">{totalFormatted}</span>
              </div>
            </div>
          </section>

          {/* Payment Settlement + Scan-to-Pay QR + Authorised Signatory */}
          <section className="grid grid-cols-1 sm:grid-cols-[1fr_205px] print:grid-cols-[1fr_195px] gap-3 items-stretch pt-1 print-avoid-break">
            <div className="min-w-0">
              {isPaid ? (
                <div className="h-full flex flex-col justify-center px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs">
                  <div className="flex items-center gap-2 text-emerald-900 font-bold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      Payment Received in Full
                      {formattedPaidDate ? ` · ${formattedPaidDate}` : ""}
                    </span>
                  </div>
                  <p className="text-[10.5px] text-emerald-800 mt-1 leading-snug">
                    Settled against {invoice.invoiceNumber}
                    {displayPaymentRef ? ` · Receipt Ref: ${displayPaymentRef}` : ""}. Thank you for
                    your business.
                  </p>
                </div>
              ) : bankDetails.hasDetails || safePaymentLinkUrl ? (
                <div className="h-full p-2.5 rounded-lg bg-gray-50 border border-gray-200 flex flex-col sm:flex-row print:flex-row gap-3 justify-between">
                  <div className="space-y-1 text-[10.5px] min-w-0 flex-1">
                    <h3 className="text-[9px] font-bold uppercase tracking-wider text-[#1e7a6a]">
                      Payment Details {bankDetails.accountNumber ? "— Bank Transfer" : ""}
                    </h3>
                    {bankDetails.accountNumber && (
                      <div className="grid grid-cols-[auto_1fr] gap-x-2.5 gap-y-0.5 text-gray-700 leading-snug">
                        <span className="text-gray-400">Bank</span>
                        <span className="font-semibold text-gray-900 truncate">
                          {bankDetails.bankName || "Settlement Bank"}
                        </span>
                        <span className="text-gray-400">Account No.</span>
                        <span className="font-mono font-extrabold text-xs text-[#102c24]">
                          {bankDetails.accountNumber}
                        </span>
                        {bankDetails.accountName && (
                          <>
                            <span className="text-gray-400">Account Name</span>
                            <span className="font-medium text-gray-900 truncate">
                              {bankDetails.accountName}
                            </span>
                          </>
                        )}
                        <span className="text-gray-400">Narration</span>
                        <span className="font-mono font-semibold text-gray-900">
                          {invoice.invoiceNumber}
                        </span>
                      </div>
                    )}
                    {bankDetails.notes && (
                      <p className="text-[10px] text-gray-600 whitespace-pre-wrap break-words leading-snug">
                        {bankDetails.notes}
                      </p>
                    )}
                    {safePaymentLinkUrl && (
                      <div className="pt-0.5 flex flex-wrap items-center gap-2">
                        <a
                          href={safePaymentLinkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1e7a6a] text-white font-semibold text-[10px] no-underline"
                        >
                          <span>Pay {totalFormatted} Online</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                        <span className="font-mono text-[9.5px] text-gray-500 truncate max-w-[190px]">
                          {formatCompactUrlLabel(safePaymentLinkUrl)}
                        </span>
                      </div>
                    )}
                  </div>

                  {paymentQr && safePaymentLinkUrl && (
                    <div className="shrink-0 flex flex-row sm:flex-col print:flex-col items-center justify-center gap-1.5 sm:border-l print:border-l sm:pl-2.5 print:pl-2.5 border-gray-200">
                      <div className="bg-white p-1 rounded border border-gray-200">
                        <svg
                          viewBox={`0 0 ${paymentQr.viewBoxSize} ${paymentQr.viewBoxSize}`}
                          className="w-[62px] h-[62px] block"
                          role="img"
                          aria-label={`Scan to pay ${invoice.invoiceNumber}`}
                        >
                          <rect
                            width={paymentQr.viewBoxSize}
                            height={paymentQr.viewBoxSize}
                            fill="#ffffff"
                          />
                          <path d={paymentQr.pathData} fill="#102c24" />
                        </svg>
                      </div>
                      <span className="text-[9px] font-bold uppercase tracking-wider text-gray-500 text-center leading-tight">
                        Scan to Pay
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="h-full flex items-center px-3 py-2 rounded-lg bg-gray-50 border border-gray-200 text-[10.5px] text-gray-500">
                  For payment instructions, contact{" "}
                  <span className="font-semibold text-gray-800 mx-1">{invoice.business.name}</span>
                  {invoice.business.phone || invoice.business.email
                    ? `(${invoice.business.phone || invoice.business.email})`
                    : ""}
                  .
                </div>
              )}
            </div>

            {/* Official Stamp & Authorised Signatory */}
            <div className="p-2.5 rounded-lg border border-gray-200 bg-[#fafcfb] flex flex-col justify-between text-center">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400">
                  Verification
                </span>
                {isPaid ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300">
                    <ShieldCheck className="w-2.5 h-2.5" />
                    Paid · Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-gray-100 text-gray-600 border border-gray-200">
                    Official Copy
                  </span>
                )}
              </div>

              <div className="pt-5 pb-1">
                <div className="font-serif italic text-sm text-[#102c24] opacity-85 truncate px-1">
                  {invoice.business.name}
                </div>
                <div className="border-t border-gray-300 mt-1 pt-1">
                  <p className="text-[9.5px] font-bold text-gray-700 truncate">
                    For: {invoice.business.name}
                  </p>
                  <p className="text-[8.5px] uppercase tracking-wider text-gray-400">
                    Authorised Signatory
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Compact 1-Line Footer */}
          <footer className="pt-2 border-t border-gray-200 flex flex-wrap items-center justify-between gap-2 text-[9.5px] text-gray-400 print-avoid-break">
            <span>
              Thank you for your patronage · Issued digitally by{" "}
              <strong className="font-semibold text-gray-600">{invoice.business.name}</strong>
            </span>
            <span className="font-semibold text-gray-500">Powered by Settlevo</span>
          </footer>
          </div>
        </div>
      </main>
    </div>
  );
}
