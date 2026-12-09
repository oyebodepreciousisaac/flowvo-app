"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Send,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  ExternalLink,
  AlertCircle,
  MessageCircle,
  Loader2,
  MoreHorizontal,
  Pencil,
  Receipt,
  Mail,
  Repeat2,
} from "lucide-react";
import {
  buildQuoteWhatsAppUrl,
  buildQuoteFollowUpWhatsAppUrl,
} from "@/lib/whatsapp";

interface QuoteDetailActionsProps {
  quoteId: string;
  quoteToken: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string | null;
  businessName?: string;
  appOrigin?: string;
  totalFormatted: string;
  currentStatus: string;
  followUpSentAt?: string | null;
  invoiceId?: string | null;
  invoiceNumber?: string | null;
  invoiceStatus?: string | null;
}

export function QuoteDetailActions({
  quoteId,
  quoteToken,
  customerName,
  customerEmail,
  customerPhone,
  businessName = "Settlevo Business",
  appOrigin = "",
  totalFormatted,
  currentStatus,
  followUpSentAt,
  invoiceId,
  invoiceNumber,
  invoiceStatus,
}: QuoteDetailActionsProps) {
  const router = useRouter();

  const [loading, setLoading] = useState(false);
  const [showSendModal, setShowSendModal] = useState(false);
  const [emailSentInModal, setEmailSentInModal] = useState(false);
  const [showConfirmPaidModal, setShowConfirmPaidModal] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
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

  const customerUrl = `/q/${quoteToken}`;
  const fullCustomerUrl = appOrigin
    ? `${appOrigin.replace(/\/$/, "")}${customerUrl}`
    : typeof window !== "undefined"
    ? `${window.location.origin}${customerUrl}`
    : customerUrl;

  const trimmedEmail = customerEmail?.trim() || "";
  const trimmedPhone = customerPhone?.trim() || "";

  const initialWhatsAppUrl = trimmedPhone
    ? buildQuoteWhatsAppUrl({
        customerPhone: trimmedPhone,
        customerName,
        businessName,
        quoteTotalFormatted: totalFormatted,
        quoteUrl: fullCustomerUrl,
      })
    : null;

  const followUpWhatsAppUrl = trimmedPhone
    ? buildQuoteFollowUpWhatsAppUrl({
        customerPhone: trimmedPhone,
        customerName,
        businessName,
        quoteTotalFormatted: totalFormatted,
        quoteUrl: fullCustomerUrl,
      })
    : null;

  async function handleConfirmPaid() {
    if (!invoiceId) {
      setErrorMsg("No linked invoice found to mark as paid.");
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/invoices/${invoiceId}/paid`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to confirm payment.");
        return;
      }
      setShowConfirmPaidModal(false);
      router.refresh();
    } catch {
      setErrorMsg("A network error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSendEmail(kind: "initial" | "followup") {
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setShowMoreMenu(false);
    try {
      const res = await fetch(`/api/quotes/${quoteId}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: "email", kind }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to send quote email.");
        return;
      }

      if (kind === "initial" && showSendModal && initialWhatsAppUrl) {
        setEmailSentInModal(true);
        router.refresh();
        return;
      }

      setShowSendModal(false);
      setSuccessMsg(
        kind === "followup"
          ? `Follow-up email sent to ${trimmedEmail}.`
          : `Quote email sent to ${trimmedEmail}.`
      );
      router.refresh();
    } catch {
      setErrorMsg("A network error occurred.");
    } finally {
      setLoading(false);
    }
  }

  function recordWhatsAppChannel(kind: "initial" | "followup") {
    // Runs alongside direct <a href={waUrl}> navigation so mobile browsers never block the WhatsApp tab.
    setShowSendModal(false);
    setEmailSentInModal(false);
    setErrorMsg(null);
    fetch(`/api/quotes/${quoteId}/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel: "whatsapp", kind }),
      keepalive: true,
    })
      .then((res) => {
        if (res.ok) {
          setSuccessMsg(
            kind === "followup"
              ? `Follow-up logged for WhatsApp with ${customerName}.`
              : `Quote marked sent via WhatsApp for ${customerName}.`
          );
          router.refresh();
        }
      })
      .catch(() => {
        // Direct WhatsApp chat already opened cleanly
      });
  }

  async function handleStatusChange(action: "accept" | "decline") {
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setShowMoreMenu(false);
    try {
      const res = await fetch(`/api/quotes/${quoteId}/${action}`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || `Failed to mark quote as ${action}ed.`);
        return;
      }
      router.refresh();
    } catch {
      setErrorMsg("A network error occurred.");
    } finally {
      setLoading(false);
    }
  }

  function handleCopyLink() {
    navigator.clipboard
      .writeText(fullCustomerUrl)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => setCopied(false));
  }

  return (
    <div className="space-y-3">
      {errorMsg && (
        <div className="flex items-center gap-2 p-3 text-xs bg-[var(--color-error-bg)] text-[var(--color-error)] rounded-[var(--radius-md)] border border-[#f8b4b4]">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 p-3 text-xs bg-[var(--color-success-bg)] text-[var(--color-primary)] rounded-[var(--radius-md)] border border-emerald-200 dark:border-emerald-800">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Primary Action + Separate Email / WhatsApp Channels + More Menu */}
      <div className="flex flex-wrap items-center gap-2">
        {currentStatus === "DRAFT" && (
          <>
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setErrorMsg(null);
                setEmailSentInModal(false);
                setShowSendModal(true);
              }}
              className="inline-flex items-center justify-center gap-2 px-4 h-10 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold rounded-[var(--radius-md)] transition-colors shadow-sm disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send quote</span>
            </button>

            {initialWhatsAppUrl && (
              <a
                href={initialWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => recordWhatsAppChannel("initial")}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 h-10 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-[var(--radius-md)] transition-colors shadow-sm"
                title="Send initial quote directly on WhatsApp"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Send WhatsApp</span>
              </a>
            )}

            <Link
              href={`/quotes/${quoteId}/edit`}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 h-10 border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)] text-[var(--color-text)] text-xs font-semibold rounded-[var(--radius-md)] transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit draft</span>
            </Link>
          </>
        )}

        {currentStatus === "SENT" && (
          <>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleStatusChange("accept")}
              className="inline-flex items-center justify-center gap-1.5 px-4 h-10 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold rounded-[var(--radius-md)] transition-colors shadow-sm disabled:opacity-60 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Mark accepted</span>
            </button>

            {followUpWhatsAppUrl && (
              <a
                href={followUpWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => recordWhatsAppChannel("followup")}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 h-10 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-[var(--radius-md)] transition-colors shadow-sm"
                title="Send a quote follow-up message on WhatsApp"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp Follow-up</span>
              </a>
            )}

            {trimmedEmail && (
              <button
                type="button"
                disabled={loading}
                onClick={() => handleSendEmail("followup")}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 h-10 border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)] text-[var(--color-text)] text-xs font-semibold rounded-[var(--radius-md)] transition-colors cursor-pointer disabled:opacity-60"
                title="Send a follow-up reminder email"
              >
                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5 text-[var(--color-primary)]" />}
                <span>Email Follow-up</span>
              </button>
            )}
          </>
        )}

        {currentStatus === "ACCEPTED" && (
          <>
            {invoiceStatus === "PAID" ? (
              <span className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-[var(--radius-md)] bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Paid in Full</span>
              </span>
            ) : invoiceId ? (
              <button
                type="button"
                disabled={loading}
                onClick={() => setShowConfirmPaidModal(true)}
                className="inline-flex items-center justify-center gap-1.5 px-4 h-10 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-[var(--radius-md)] transition-colors shadow-sm cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Confirm Payment Received</span>
              </button>
            ) : null}

            {invoiceId && (
              <Link
                href={`/invoices/${invoiceId}`}
                className="inline-flex items-center gap-1.5 px-3.5 h-10 text-xs font-semibold rounded-[var(--radius-md)] border border-[var(--color-border)] text-[var(--color-text)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)] transition-colors"
              >
                <Receipt className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                <span>Invoice ({invoiceNumber || "View"})</span>
              </Link>
            )}

            {initialWhatsAppUrl && (
              <a
                href={initialWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 h-10 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-[var(--radius-md)] transition-colors shadow-sm"
                title="Open customer WhatsApp chat with quote link"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
            )}
          </>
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
                onClick={handleCopyLink}
                className="w-full flex items-center gap-2 px-3.5 py-2.5 text-left text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />}
                <span>{copied ? "Link copied!" : "Copy customer quote link"}</span>
              </button>

              <a
                href={customerUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setShowMoreMenu(false)}
                className="w-full flex items-center gap-2 px-3.5 py-2.5 text-left text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
                <span>Preview customer page</span>
              </a>

              <Link
                href={`/quotes/new?duplicate=${quoteId}`}
                onClick={() => setShowMoreMenu(false)}
                className="w-full flex items-center gap-2 px-3.5 py-2.5 text-left text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
              >
                <Repeat2 className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
                <span>Duplicate quote</span>
              </Link>

              {currentStatus === "SENT" && trimmedEmail && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleSendEmail("initial")}
                  className="w-full flex items-center gap-2 px-3.5 py-2.5 text-left text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
                  <span>Resend quote email</span>
                </button>
              )}

              {currentStatus === "SENT" && initialWhatsAppUrl && (
                <a
                  href={initialWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    setShowMoreMenu(false);
                    recordWhatsAppChannel("initial");
                  }}
                  className="w-full flex items-center gap-2 px-3.5 py-2.5 text-left text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Resend initial quote on WhatsApp</span>
                </a>
              )}

              {currentStatus === "SENT" && (
                <>
                  <div className="my-1 border-t border-[var(--color-border)]" />
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleStatusChange("decline")}
                    className="w-full flex items-center gap-2 px-3.5 py-2.5 text-left text-[var(--color-error)] hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Mark as declined</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {currentStatus === "SENT" && (
        <p className="text-[11px] text-[var(--color-text-muted)] leading-snug">
          <strong className="text-[var(--color-text-secondary)]">Next step:</strong> When{" "}
          {customerName} taps <em>Accept</em> on their link (or you tap <em>Mark accepted</em>),
          Settlevo creates the job and prepares the invoice automatically.
        </p>
      )}

      {currentStatus === "SENT" && followUpSentAt && (
        <p className="text-[11px] text-[var(--color-text-muted)]">
          Follow-up last recorded on{" "}
          {new Date(followUpSentAt).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
          .
        </p>
      )}

      {/* Send Confirmation Modal */}
      {showSendModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--color-overlay)]">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] shadow-[var(--shadow-modal)] max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-[var(--color-text)]">
              {emailSentInModal ? "Quote email sent!" : `Send quote to ${customerName}`}
            </h3>

            {emailSentInModal ? (
              <div className="space-y-4">
                <div className="flex items-start gap-2.5 p-3 rounded-[var(--radius-md)] bg-[var(--color-success-bg)] text-[var(--color-primary)] text-xs">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Email delivered to <strong>{trimmedEmail}</strong> and quote status updated to{" "}
                    <strong>SENT</strong>. You can also send it directly on WhatsApp now:
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--color-border)]">
                  <button
                    type="button"
                    onClick={() => {
                      setShowSendModal(false);
                      setEmailSentInModal(false);
                    }}
                    className="px-4 h-10 text-xs font-medium rounded-[var(--radius-md)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-muted)] cursor-pointer"
                  >
                    Done
                  </button>
                  {initialWhatsAppUrl && (
                    <a
                      href={initialWhatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => recordWhatsAppChannel("initial")}
                      className="inline-flex items-center gap-1.5 px-4 h-10 text-xs font-semibold rounded-[var(--radius-md)] bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Open WhatsApp Now</span>
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <>
                {errorMsg && (
                  <div className="flex items-start gap-2 p-3 text-xs bg-[var(--color-error-bg)] text-[var(--color-error)] rounded-[var(--radius-md)] border border-[#f8b4b4]">
                    <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div className="bg-[var(--color-surface-muted)] rounded-[var(--radius-md)] p-3 text-xs text-[var(--color-text-secondary)] space-y-1.5">
                  <div>
                    Total amount: <strong className="font-semibold text-[var(--color-text)]">{totalFormatted}</strong>
                  </div>
                  <div>
                    • <strong>Email (Automatic):</strong>{" "}
                    {trimmedEmail ? (
                      <>
                        Sends automatically to <span className="font-medium text-[var(--color-primary)]">{trimmedEmail}</span>
                      </>
                    ) : (
                      <span className="text-[var(--color-text-muted)] italic">No customer email — use WhatsApp or Copy Link</span>
                    )}
                  </div>
                  <div>
                    • <strong>WhatsApp (Pre-filled Chat):</strong>{" "}
                    {trimmedPhone ? (
                      <>
                        Opens WhatsApp chat to <span className="font-medium text-emerald-700 dark:text-emerald-400">{trimmedPhone}</span> so you tap Send
                      </>
                    ) : (
                      <span className="text-[var(--color-text-muted)] italic">No customer WhatsApp number saved</span>
                    )}
                  </div>
                </div>

                <p className="text-xs text-[var(--color-text-muted)]">
                  Sending updates the status to <strong>SENT</strong>{trimmedEmail ? " and schedules automatic email follow-ups." : "."}
                </p>

                <div className="pt-3 border-t border-[var(--color-border)] flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => setShowSendModal(false)}
                    className="px-4 h-10 text-xs font-medium rounded-[var(--radius-md)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-muted)] cursor-pointer"
                  >
                    Cancel
                  </button>

                  {initialWhatsAppUrl && (
                    <a
                      href={initialWhatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => recordWhatsAppChannel("initial")}
                      className="inline-flex items-center gap-1.5 px-4 h-10 text-xs font-semibold rounded-[var(--radius-md)] bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Send via WhatsApp</span>
                    </a>
                  )}

                  {trimmedEmail ? (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleSendEmail("initial")}
                      className="inline-flex items-center gap-1.5 px-4 h-10 text-xs font-semibold rounded-[var(--radius-md)] bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white disabled:opacity-60 shadow-sm cursor-pointer"
                    >
                      {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                      <span>{loading ? "Sending..." : initialWhatsAppUrl ? "Send Email First" : "Send Email"}</span>
                    </button>
                  ) : !initialWhatsAppUrl ? (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => recordWhatsAppChannel("initial")}
                      className="px-4 h-10 text-xs font-semibold rounded-[var(--radius-md)] bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white disabled:opacity-60 shadow-sm cursor-pointer"
                    >
                      Mark Sent &amp; Copy Link
                    </button>
                  ) : null}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Confirm Payment Received Modal */}
      {showConfirmPaidModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--color-overlay)]">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] shadow-[var(--shadow-modal)] max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-emerald-600">
              <CheckCircle2 className="w-5 h-5" />
              <h3 className="text-base font-bold text-[var(--color-text)]">
                Confirm Payment Received?
              </h3>
            </div>

            <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
              Confirm that full payment of <strong className="text-[var(--color-text)]">{totalFormatted}</strong> has been received from{" "}
              <strong className="text-[var(--color-text)]">{customerName}</strong>.
            </p>

            <div className="bg-[var(--color-surface-muted)] rounded-[var(--radius-md)] p-3 text-xs text-[var(--color-text-secondary)] space-y-1">
              <div>Invoice: <strong className="font-semibold text-[var(--color-text)]">{invoiceNumber || "Linked Invoice"}</strong></div>
              <div>Amount: <strong className="font-semibold text-[var(--color-text)]">{totalFormatted}</strong></div>
            </div>

            <div className="pt-3 border-t border-[var(--color-border)] flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => setShowConfirmPaidModal(false)}
                className="px-4 h-10 text-xs font-medium rounded-[var(--radius-md)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleConfirmPaid}
                className="px-4 h-10 text-xs font-semibold rounded-[var(--radius-md)] bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 shadow-sm cursor-pointer"
              >
                {loading ? (
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Confirming...
                  </span>
                ) : (
                  "Yes, Confirm Paid"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
