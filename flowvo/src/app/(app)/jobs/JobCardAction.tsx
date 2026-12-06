"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, FileText, AlertCircle } from "lucide-react";
import { enqueueOfflineAction } from "@/lib/offline-queue";

interface JobCardActionProps {
  jobId: string;
  customerName: string;
  amountFormatted: string;
  status: string;
  invoiceId?: string;
  workLabelSingular?: string;
}

export function JobCardAction({
  jobId,
  customerName,
  amountFormatted,
  status,
  invoiceId,
  workLabelSingular = "Work",
}: JobCardActionProps) {
  const workLower = workLabelSingular.toLowerCase();
  const hasExistingInvoice = Boolean(invoiceId);
  const router = useRouter();
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [queuedOffline, setQueuedOffline] = useState(false);

  async function handleMarkComplete() {
    setLoading(true);
    setErrorMsg(null);

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      enqueueOfflineAction({
        endpoint: `/api/jobs/${jobId}`,
        method: "PATCH",
        body: { status: "COMPLETE" },
        label: `Complete ${workLower} for ${customerName}`,
      });
      setQueuedOffline(true);
      setShowModal(false);
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(`/api/jobs/${jobId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "COMPLETE" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to mark job complete.");
        return;
      }
      setShowModal(false);
      router.refresh();
    } catch {
      enqueueOfflineAction({
        endpoint: `/api/jobs/${jobId}`,
        method: "PATCH",
        body: { status: "COMPLETE" },
        label: `Complete ${workLower} for ${customerName}`,
      });
      setQueuedOffline(true);
      setShowModal(false);
    } finally {
      setLoading(false);
    }
  }

  if (queuedOffline) {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-[var(--radius-md)] bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>Queued offline</span>
      </span>
    );
  }

  if (status === "COMPLETE") {
    return (
      <Link
        href={invoiceId ? `/invoices/${invoiceId}` : "/invoices"}
        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-[var(--radius-md)] bg-[var(--color-primary-subtle)] hover:bg-[#d6ece7] text-[var(--color-primary)] transition-colors"
      >
        <FileText className="w-3.5 h-3.5" />
        <span>View invoice</span>
      </Link>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowModal(true)}
        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-[var(--radius-md)] bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] active:bg-[var(--color-primary-active)] text-white transition-colors shadow-sm min-h-[36px]"
      >
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>Mark complete</span>
      </button>

      {/* Confirmation Modal per DESIGN.md */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--color-overlay)]">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] shadow-[var(--shadow-modal)] max-w-md w-full p-6 space-y-4 animate-in fade-in duration-150">
            <h3 className="text-base font-bold text-[var(--color-text)]">
              Mark {workLower} complete for {customerName}?
            </h3>

            <div className="bg-[var(--color-surface-muted)] rounded-[var(--radius-md)] p-3 text-xs text-[var(--color-text-secondary)] space-y-1">
              <div>Amount: <strong className="font-semibold text-[var(--color-text)]">{amountFormatted}</strong></div>
              <div>
                {hasExistingInvoice
                  ? `This will mark the ${workLower} as complete. An invoice is already created for this quote — you can view and track it right after.`
                  : `This will mark the ${workLower} complete and automatically create a draft invoice ready to review and send.`}
              </div>
            </div>

            {errorMsg && (
              <div className="flex items-center gap-2 p-2.5 text-xs bg-[var(--color-error-bg)] text-[var(--color-error)] rounded-[var(--radius-md)] border border-[#f8b4b4]">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="pt-3 border-t border-[var(--color-border)] flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => setShowModal(false)}
                className="px-4 py-2 text-xs font-medium rounded-[var(--radius-md)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-muted)] transition-colors min-h-[44px]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleMarkComplete}
                className="px-5 py-2 text-xs font-semibold rounded-[var(--radius-md)] bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white transition-colors disabled:opacity-60 shadow-sm min-h-[44px]"
              >
                {loading ? "Completing..." : "Confirm complete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
