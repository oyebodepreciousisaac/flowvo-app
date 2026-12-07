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
} from "lucide-react";
import { buildQuoteWhatsAppUrl } from "@/lib/whatsapp";

interface QuoteDetailActionsProps {
  quoteId: string;
  quoteToken: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string | null;
  businessName?: string;
  totalFormatted: string;
  currentStatus: string;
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
  totalFormatted,
  currentStatus,
  invoiceId,
  invoiceNumber,
  invoiceStatus,
}: QuoteDetailActionsProps) {
  const router = useRouter();

  const [loading, setLoading] = useState(false);
  const [showSendModal, setShowSendModal] = useState(false);
  const [showConfirmPaidModal, setShowConfirmPaidModal] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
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
  const getFullCustomerUrl = () =>
    typeof window !== "undefined" ? `${window.location.origin}${customerUrl}` : customerUrl;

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

  async function handleSendQuote() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/quotes/${quoteId}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: "email" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to send quote email.");
        return;
      }
      setShowSendModal(false);

      if (customerPhone) {
        const waUrl = buildQuoteWhatsAppUrl({
          customerPhone,
          customerName,
          businessName,
          quoteTotalFormatted: totalFormatted,
          quoteUrl: getFullCustomerUrl(),
        });
        window.open(waUrl, "_blank", "noopener,noreferrer");
      }

      router.refresh();
    } catch {
      setErrorMsg("A network error occurred.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSendWhatsAppOnly() {
    setLoading(true);
    setErrorMsg(null);
    try {
      if (currentStatus === "DRAFT") {
        const res = await fetch(`/api/quotes/${quoteId}/send`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ channel: "whatsapp" }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error || "Failed to update quote status.");
          return;
        }
      }

      if (customerPhone) {
        const waUrl = buildQuoteWhatsAppUrl({
          customerPhone,
          customerName,
          businessName,
          quoteTotalFormatted: totalFormatted,
          quoteUrl: getFullCustomerUrl(),
        });
        window.open(waUrl, "_blank", "noopener,noreferrer");
      }

      router.refresh();
    } catch {
      setErrorMsg("A network error occurred.");
    } finally {
      setLoading(false);
    }
  }

  async function handleStatusChange(action: "accept" | "decline") {
    setLoading(true);
    setErrorMsg(null);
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
    navigator.clipboard.writeText(getFullCustomerUrl()).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => setCopied(false));
  }

  return (
    <div className="space-y-3">
      {errorMsg && (
        <div className="flex items-center gap-2 p-3 text-xs bg-[var(--color-error-bg)] text-[var(--color-error)] rounded-[var(--radius-md)] border border-[#f8b4b4]">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Primary Action + WhatsApp + More Menu */}
      <div className="flex flex-wrap items-center gap-2">
        {currentStatus === "DRAFT" && (
          <>
            <button
              type="button"
              disabled={loading}
              onClick={() => setShowSendModal(true)}
              className="inline-flex items-center justify-center gap-2 px-4 h-10 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold rounded-[var(--radius-md)] transition-colors shadow-sm disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send quote</span>
            </button>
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
          <button
            type="button"
            disabled={loading}
            onClick={() => handleStatusChange("accept")}
            className="inline-flex items-center justify-center gap-1.5 px-4 h-10 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold rounded-[var(--radius-md)] transition-colors shadow-sm disabled:opacity-60 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Mark accepted</span>
          </button>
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
          </>
        )}

        {/* WhatsApp Primary Channel */}
        {customerPhone && (
          <button
            type="button"
            disabled={loading}
            onClick={handleSendWhatsAppOnly}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 h-10 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-[var(--radius-md)] transition-colors shadow-sm cursor-pointer disabled:opacity-60"
            title="Send quote directly via WhatsApp"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>WhatsApp</span>
          </button>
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
            <div className="absolute right-0 sm:left-0 sm:right-auto mt-1.5 w-56 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xl py-1.5 z-30 text-xs">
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

      {/* Send Confirmation Modal */}
      {showSendModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--color-overlay)]">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] shadow-[var(--shadow-modal)] max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-[var(--color-text)]">
              Send quote to {customerName}?
            </h3>

            <div className="bg-[var(--color-surface-muted)] rounded-[var(--radius-md)] p-3 text-xs text-[var(--color-text-secondary)] space-y-1.5">
              <div>Total amount: <strong className="font-semibold text-[var(--color-text)]">{totalFormatted}</strong></div>
              <div>
                • <strong>Email:</strong>{" "}
                {customerEmail ? (
                  <>Sent to <span className="font-medium text-[var(--color-primary)]">{customerEmail}</span></>
                ) : (
                  <span className="text-[var(--color-text-muted)] italic">No customer email — use WhatsApp or Copy Link</span>
                )}
              </div>
              {customerPhone && (
                <div>• <strong>WhatsApp:</strong> Opens chat to <span className="font-medium text-emerald-700">{customerPhone}</span></div>
              )}
            </div>

            <p className="text-xs text-[var(--color-text-muted)]">
              Once sent, the status updates to <strong>SENT</strong>{customerEmail ? " and a 3-day follow-up reminder is scheduled." : "."}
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
              {customerEmail ? (
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleSendQuote}
                  className="px-4 h-10 text-xs font-semibold rounded-[var(--radius-md)] bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white disabled:opacity-60 shadow-sm cursor-pointer"
                >
                  {loading ? "Sending..." : "Send quote"}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={loading}
                  onClick={async () => {
                    setShowSendModal(false);
                    await handleSendWhatsAppOnly();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 h-10 text-xs font-semibold rounded-[var(--radius-md)] bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 shadow-sm cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>{loading ? "Preparing..." : customerPhone ? "Send via WhatsApp" : "Mark as Sent"}</span>
                </button>
              )}
            </div>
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
