"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Send,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Printer,
  Copy,
  Check,
  ExternalLink,
  MessageCircle,
  Eye,
  Coins,
  MoreHorizontal,
  Repeat2,
} from "lucide-react";
import { buildInvoiceWhatsAppUrl, buildInvoicePaymentReminderWhatsAppUrl } from "@/lib/whatsapp";
import { SUPPORTED_CURRENCIES, convertCurrency, formatAmount } from "@/lib/currency";

interface InvoiceDetailActionsProps {
  invoiceId: string;
  invoiceToken?: string | null;
  invoiceNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string | null;
  businessName?: string;
  totalFormatted: string;
  currentStatus: string;
  emailDeliveryStatus: string;
  dueDateFormatted: string;
  paymentLinkUrl?: string | null;
  businessCurrency?: string;
  invoiceCurrency?: string;
  invoiceTotalPence?: number;
}

export function InvoiceDetailActions({
  invoiceId,
  invoiceToken,
  invoiceNumber,
  customerName,
  customerEmail,
  customerPhone,
  businessName = "Settlevo Business",
  totalFormatted,
  currentStatus,
  emailDeliveryStatus,
  dueDateFormatted,
  paymentLinkUrl,
  businessCurrency = "NGN",
  invoiceCurrency = "NGN",
  invoiceTotalPence = 0,
}: InvoiceDetailActionsProps) {
  const router = useRouter();

  const [loading, setLoading] = useState(false);
  const [showSendModal, setShowSendModal] = useState(false);
  const [emailSentInModal, setEmailSentInModal] = useState(false);
  const [showPaidModal, setShowPaidModal] = useState(false);
  const [showCurrencyModal, setShowCurrencyModal] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [selectedCurrency, setSelectedCurrency] = useState(businessCurrency);
  const [convertAmounts, setConvertAmounts] = useState(true);
  const [currencyLoading, setCurrencyLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedPublicLink, setCopiedPublicLink] = useState(false);
  const [paymentWarning, setPaymentWarning] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showMoreMenu) return;
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowMoreMenu(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setShowMoreMenu(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [showMoreMenu]);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const publicToken = invoiceToken || invoiceId;
  const publicInvoiceUrl = `${origin}/invoices/view/${publicToken}`;

  const whatsappUrl = customerPhone
    ? buildInvoiceWhatsAppUrl({
        customerPhone,
        customerName,
        businessName,
        invoiceNumber,
        invoiceTotalFormatted: totalFormatted,
        dueDateFormatted,
        invoiceUrl: publicInvoiceUrl,
      })
    : null;

  function copyPublicLink() {
    navigator.clipboard.writeText(publicInvoiceUrl);
    setCopiedPublicLink(true);
    setTimeout(() => setCopiedPublicLink(false), 2500);
  }

  function copyPaymentLink() {
    if (!paymentLinkUrl) return;
    navigator.clipboard.writeText(paymentLinkUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  }

  async function handleSendInvoice() {
    setLoading(true);
    setErrorMsg(null);
    setPaymentWarning(null);
    try {
      const res = await fetch(`/api/invoices/${invoiceId}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: "email" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to send invoice email.");
        return;
      }

      if (data.paymentWarning) {
        setPaymentWarning(data.paymentWarning);
      }

      if (whatsappUrl) {
        setEmailSentInModal(true);
        router.refresh();
        return;
      }

      setShowSendModal(false);
      router.refresh();
    } catch {
      setErrorMsg("A network error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function recordWhatsAppSent(waitForResponse = false) {
    setErrorMsg(null);
    setPaymentWarning(null);

    if (currentStatus !== "DRAFT") {
      setShowSendModal(false);
      setEmailSentInModal(false);
      return;
    }

    if (waitForResponse) {
      setLoading(true);
      try {
        const res = await fetch(`/api/invoices/${invoiceId}/send`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ channel: "whatsapp" }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErrorMsg(data.error || "Failed to mark invoice as sent.");
          return;
        }
        if (data.paymentWarning) {
          setPaymentWarning(data.paymentWarning);
        }
        setShowSendModal(false);
        setEmailSentInModal(false);
        router.refresh();
      } catch {
        setErrorMsg("A network error occurred. Please try again.");
      } finally {
        setLoading(false);
      }
      return;
    }

    setShowSendModal(false);
    setEmailSentInModal(false);
    fetch(`/api/invoices/${invoiceId}/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel: "whatsapp" }),
      keepalive: true,
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (data?.paymentWarning) {
          setPaymentWarning(data.paymentWarning);
        }
        if (res.ok) router.refresh();
      })
      .catch(() => {});
  }

  async function handleMarkPaid() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/invoices/${invoiceId}/paid`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to mark invoice as paid.");
        return;
      }
      setShowPaidModal(false);
      router.refresh();
    } catch {
      setErrorMsg("A network error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCurrencyChange() {
    setCurrencyLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/invoices/${invoiceId}/currency`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currency: selectedCurrency,
          convertAmount: convertAmounts,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to update invoice currency");
        return;
      }
      setShowCurrencyModal(false);
      router.refresh();
    } catch {
      setErrorMsg("A network error occurred. Please try again.");
    } finally {
      setCurrencyLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      {invoiceCurrency.toUpperCase() !== businessCurrency.toUpperCase() && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-[var(--radius-md)] bg-[var(--color-surface-muted)] border border-[var(--color-border)] text-xs text-[var(--color-text)]">
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-[var(--color-primary)] shrink-0" />
            <span>
              Recorded in <strong>{invoiceCurrency}</strong> (Workspace: <strong>{businessCurrency}</strong>).
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedCurrency(businessCurrency);
              setShowCurrencyModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[var(--color-surface)] hover:bg-[var(--color-primary-subtle)] text-[var(--color-primary)] border border-[var(--color-border)] font-semibold cursor-pointer shrink-0 transition-colors text-xs"
          >
            <Coins className="w-3.5 h-3.5" />
            <span>Convert to {businessCurrency}</span>
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 p-3 text-xs bg-[var(--color-error-bg)] text-[var(--color-error)] rounded-[var(--radius-md)] border border-[#f8b4b4]">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {paymentWarning && (
        <div className="flex items-start gap-2.5 p-3 text-xs bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 rounded-[var(--radius-md)] border border-amber-200 dark:border-amber-800">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-600" />
          <span>{paymentWarning}</span>
        </div>
      )}

      {emailDeliveryStatus === "BOUNCED" && (
        <div className="flex items-start gap-2.5 p-3 text-xs bg-[var(--color-status-overdue)] text-[var(--color-error)] rounded-[var(--radius-md)] border border-[#f8b4b4]">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Email bounced:</span> Delivery to{" "}
            <strong>{customerEmail}</strong> failed. Try WhatsApp or check the email address.
          </div>
        </div>
      )}

      {/* Primary Action + WhatsApp + More Menu */}
      <div className="flex flex-wrap items-center gap-2">
        {currentStatus === "DRAFT" && (
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setErrorMsg(null);
              setEmailSentInModal(false);
              setShowSendModal(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 h-10 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold rounded-[var(--radius-md)] transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send invoice</span>
          </button>
        )}

        {(currentStatus === "SENT" || currentStatus === "OVERDUE") && (
          <button
            type="button"
            disabled={loading}
            onClick={() => setShowPaidModal(true)}
            className="inline-flex items-center justify-center gap-2 px-4 h-10 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold rounded-[var(--radius-md)] transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Mark as paid</span>
          </button>
        )}

        {currentStatus === "PAID" && (
          <>
            <Link
              href={`/invoices/${invoiceId}/print`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-4 h-10 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold rounded-[var(--radius-md)] transition-colors shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Download Receipt (PDF)</span>
            </Link>
            <Link
              href={`/invoices/new?duplicate=${invoiceId}`}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 h-10 border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)] text-[var(--color-text)] text-xs font-semibold rounded-[var(--radius-md)] transition-colors"
            >
              <Repeat2 className="w-3.5 h-3.5 text-[var(--color-primary)]" />
              <span>Bill Again</span>
            </Link>
          </>
        )}

        {/* Primary WhatsApp Channel */}
        {whatsappUrl && currentStatus === "DRAFT" && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => void recordWhatsAppSent(false)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 h-10 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-[var(--radius-md)] transition-colors shadow-sm"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Send WhatsApp</span>
          </a>
        )}

        {(currentStatus === "SENT" || currentStatus === "OVERDUE") && customerPhone && (
          <a
            href={buildInvoicePaymentReminderWhatsAppUrl({
              customerPhone,
              customerName,
              businessName,
              invoiceNumber,
              invoiceTotalFormatted: totalFormatted,
              dueDateFormatted,
              invoiceUrl: publicInvoiceUrl,
              isOverdue: currentStatus === "OVERDUE",
            })}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 h-10 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-[var(--radius-md)] transition-colors shadow-sm"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>WhatsApp Reminder</span>
          </a>
        )}

        {/* More Actions Dropdown */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setShowMoreMenu((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 h-10 text-xs font-semibold rounded-[var(--radius-md)] border border-[var(--color-border)] text-[var(--color-text)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)] transition-colors cursor-pointer"
            aria-expanded={showMoreMenu}
          >
            <MoreHorizontal className="w-4 h-4" />
            <span>More</span>
          </button>

          {showMoreMenu && (
            <div className="absolute right-0 sm:left-0 sm:right-auto mt-1.5 w-60 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xl py-1.5 z-30 text-xs">
              <button
                type="button"
                onClick={copyPublicLink}
                className="w-full flex items-center gap-2 px-3.5 py-2.5 text-left text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] cursor-pointer"
              >
                {copiedPublicLink ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
                )}
                <span>{copiedPublicLink ? "Customer link copied!" : "Copy customer invoice link"}</span>
              </button>

              <Link
                href={`/invoices/view/${publicToken}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setShowMoreMenu(false)}
                className="w-full flex items-center gap-2 px-3.5 py-2.5 text-left text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
              >
                <Eye className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
                <span>Preview customer checkout</span>
              </Link>

              <Link
                href={`/invoices/${invoiceId}/print`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setShowMoreMenu(false)}
                className="w-full flex items-center gap-2 px-3.5 py-2.5 text-left text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
              >
                <Printer className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
                <span>Print / PDF</span>
              </Link>

              <Link
                href={`/invoices/new?duplicate=${invoiceId}`}
                onClick={() => setShowMoreMenu(false)}
                className="w-full flex items-center gap-2 px-3.5 py-2.5 text-left text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
              >
                <Repeat2 className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
                <span>Duplicate / Bill again</span>
              </Link>

              {whatsappUrl && currentStatus !== "DRAFT" && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setShowMoreMenu(false)}
                  className="w-full flex items-center gap-2 px-3.5 py-2.5 text-left text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Send invoice via WhatsApp</span>
                </a>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  setSelectedCurrency(businessCurrency);
                  setShowCurrencyModal(true);
                }}
                className="w-full flex items-center gap-2 px-3.5 py-2.5 text-left text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
                <span>Change currency ({invoiceCurrency})</span>
              </button>

              {paymentLinkUrl && currentStatus !== "PAID" && (
                <>
                  <div className="my-1 border-t border-[var(--color-border)]" />
                  <button
                    type="button"
                    onClick={copyPaymentLink}
                    className="w-full flex items-center gap-2 px-3.5 py-2.5 text-left text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] cursor-pointer"
                  >
                    {copiedLink ? (
                      <Check className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
                    )}
                    <span>{copiedLink ? "Payment link copied!" : "Copy payment link"}</span>
                  </button>
                  <a
                    href={paymentLinkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setShowMoreMenu(false)}
                    className="w-full flex items-center gap-2 px-3.5 py-2.5 text-left text-[var(--color-primary)] hover:bg-[var(--color-surface-muted)]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open payment page</span>
                  </a>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {(currentStatus === "SENT" || currentStatus === "OVERDUE") && (
        <p className="text-[11px] text-[var(--color-text-muted)] leading-snug">
          <strong className="text-[var(--color-text-secondary)]">Next step:</strong> Share the
          customer link via WhatsApp or wait for online checkout — Settlevo marks this{" "}
          <span className="font-semibold text-[var(--color-primary)]">Paid</span> automatically or
          tap <em>Mark as paid</em> if they transferred directly to your bank.
        </p>
      )}

      {/* Modal: Review & Send Confirmation */}
      {showSendModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--color-overlay)]">
          <div className="w-full max-w-md bg-[var(--color-surface)] rounded-[var(--radius-lg)] border border-[var(--color-border)] p-6 shadow-xl space-y-4">
            {emailSentInModal ? (
              <div className="space-y-4">
                <h3 className="text-base font-bold text-[var(--color-text)]">
                  Invoice {invoiceNumber} emailed!
                </h3>
                <div className="flex items-start gap-2.5 p-3 rounded-[var(--radius-md)] bg-[var(--color-success-bg)] text-[var(--color-primary)] text-xs">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Email sent to <strong>{customerEmail}</strong>. You can also send this invoice directly on WhatsApp now:
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--color-border)]">
                  <button
                    type="button"
                    onClick={() => {
                      setShowSendModal(false);
                      setEmailSentInModal(false);
                    }}
                    className="px-4 h-10 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text)] rounded-[var(--radius-md)] border border-[var(--color-border)] cursor-pointer"
                  >
                    Done
                  </button>
                  {whatsappUrl && (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        setShowSendModal(false);
                        setEmailSentInModal(false);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 h-10 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-[var(--radius-md)] shadow-sm"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Open WhatsApp Now</span>
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div>
                  <h3 className="text-base font-bold text-[var(--color-text)]">
                    Send invoice {invoiceNumber}
                  </h3>
                  {errorMsg && (
                    <div className="mt-2 flex items-start gap-2 p-2.5 text-xs bg-[var(--color-error-bg)] text-[var(--color-error)] rounded-[var(--radius-md)] border border-[#f8b4b4]">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}
                  <div className="mt-3 p-3 bg-[var(--color-surface-muted)] rounded-[var(--radius-md)] border border-[var(--color-border)] text-xs space-y-1.5">
                    <div>Total amount: <strong className="font-semibold text-[var(--color-text)]">{totalFormatted}</strong></div>
                    <div>
                      • <strong>Email (Automatic):</strong>{" "}
                      {customerEmail ? (
                        <>Sends automatically to <span className="font-semibold text-[var(--color-text)]">{customerEmail}</span></>
                      ) : (
                        <span className="text-[var(--color-text-muted)] italic">No customer email — use WhatsApp or Copy Link</span>
                      )}
                    </div>
                    {customerPhone && (
                      <div>• <strong>WhatsApp (Pre-filled Chat):</strong> Opens chat to <span className="font-semibold text-emerald-700 dark:text-emerald-400">{customerPhone}</span></div>
                    )}
                    <div>• <strong>Due date:</strong> <span className="font-semibold text-[var(--color-text)]">{dueDateFormatted}</span></div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--color-border)]">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => setShowSendModal(false)}
                    className="px-4 h-10 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text)] rounded-[var(--radius-md)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  {whatsappUrl && (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void recordWhatsAppSent(false)}
                      className="inline-flex items-center gap-1.5 px-4 h-10 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-[var(--radius-md)] shadow-sm"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Send via WhatsApp</span>
                    </a>
                  )}
                  {customerEmail ? (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleSendInvoice}
                      className="inline-flex items-center gap-1.5 px-4 h-10 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold rounded-[var(--radius-md)] shadow-sm disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{loading ? "Sending..." : whatsappUrl ? "Send Email First" : "Confirm & send"}</span>
                    </button>
                  ) : !whatsappUrl ? (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void recordWhatsAppSent(true)}
                      className="inline-flex items-center gap-1.5 px-4 h-10 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-[var(--radius-md)] shadow-sm disabled:opacity-50 cursor-pointer"
                    >
                      <span>{loading ? "Saving..." : "Mark as Sent"}</span>
                    </button>
                  ) : null}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Modal: Mark as Paid Confirmation */}
      {showPaidModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--color-overlay)]">
          <div className="w-full max-w-md bg-[var(--color-surface)] rounded-[var(--radius-lg)] border border-[var(--color-border)] p-6 shadow-xl space-y-4">
            <div>
              <h3 className="text-base font-bold text-[var(--color-text)]">
                Mark invoice {invoiceNumber} as paid
              </h3>
              <p className="mt-2 text-xs text-[var(--color-text-secondary)] leading-relaxed">
                Confirm you have received full payment of{" "}
                <strong className="text-[var(--color-text)]">{totalFormatted}</strong> from{" "}
                <strong className="text-[var(--color-text)]">{customerName}</strong>.
              </p>
              <div className="mt-3 p-3 bg-[var(--color-status-action)] text-[#8C5A00] rounded-[var(--radius-md)] border border-[#edd7a6] text-xs leading-relaxed">
                <span className="font-bold">Next automatic action:</span> Marking this invoice as paid
                will queue your follow-up review request to {customerName} if configured.
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--color-border)]">
              <button
                type="button"
                disabled={loading}
                onClick={() => setShowPaidModal(false)}
                className="px-4 h-10 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text)] rounded-[var(--radius-md)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleMarkPaid}
                className="inline-flex items-center gap-1.5 px-4 h-10 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold rounded-[var(--radius-md)] shadow-sm disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{loading ? "Saving..." : "Confirm paid"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Switch / Convert Currency */}
      {showCurrencyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--color-overlay)]">
          <div className="w-full max-w-md bg-[var(--color-surface)] rounded-[var(--radius-lg)] border border-[var(--color-border)] p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-2 text-[var(--color-text)]">
              <Coins className="w-5 h-5 text-[var(--color-primary)]" />
              <h3 className="text-base font-bold">
                Update Currency for {invoiceNumber}
              </h3>
            </div>

            <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
              Current currency: <strong>{invoiceCurrency}</strong> ({totalFormatted}).
              Workspace default: <strong>{businessCurrency}</strong>.
            </p>

            <div className="space-y-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text)] mb-1">
                  Select New Currency
                </label>
                <select
                  value={selectedCurrency}
                  onChange={(e) => setSelectedCurrency(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                >
                  {Object.entries(SUPPORTED_CURRENCIES).map(([code, config]) => (
                    <option key={code} value={code}>
                      {config.flag} {config.code} — {config.name} ({config.symbol})
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 rounded-[var(--radius-md)] bg-[var(--color-surface-muted)] border border-[var(--color-border)]">
                <label className="flex items-start gap-2 cursor-pointer text-xs text-[var(--color-text)]">
                  <input
                    type="checkbox"
                    checked={convertAmounts}
                    onChange={(e) => setConvertAmounts(e.target.checked)}
                    className="mt-0.5 rounded border-[var(--color-border)] text-[var(--color-primary)] cursor-pointer"
                  />
                  <div>
                    <span className="font-semibold block">Convert amount using exchange rate</span>
                    <span className="text-[11px] text-[var(--color-text-secondary)] block mt-0.5">
                      {convertAmounts ? (
                        <>
                          Converts {totalFormatted} to approx{" "}
                          <strong className="text-[var(--color-primary)]">
                            {formatAmount(
                              convertCurrency(invoiceTotalPence, invoiceCurrency, selectedCurrency),
                              selectedCurrency
                            )}
                          </strong>
                        </>
                      ) : (
                        "Keep numerical figure as-is and only change currency symbol."
                      )}
                    </span>
                  </div>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
              <button
                type="button"
                disabled={currencyLoading}
                onClick={() => setShowCurrencyModal(false)}
                className="px-4 h-10 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text)] rounded-[var(--radius-md)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={currencyLoading || selectedCurrency === invoiceCurrency}
                onClick={handleCurrencyChange}
                className="inline-flex items-center gap-1.5 px-4 h-10 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold rounded-[var(--radius-md)] shadow-sm disabled:opacity-50 cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5" />
                <span>{currencyLoading ? "Updating..." : "Save Currency"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
