"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";

interface LeadStatusActionsProps {
  leadId: string;
  currentStatus: string;
}

export function LeadStatusActions({ leadId, currentStatus }: LeadStatusActionsProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function updateStatus(newStatus: string) {
    if (newStatus === currentStatus) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/leads/${leadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setErrorMsg(data.error || "Could not update lead status. Please try again.");
        return;
      }
      router.refresh();
    } catch {
      setErrorMsg("Network error while updating status. Check your connection.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-[var(--color-text-secondary)] font-medium">Update status:</span>
        {currentStatus !== "CONTACTED" && currentStatus !== "WON" && (
          <button
            type="button"
            disabled={loading}
            onClick={() => updateStatus("CONTACTED")}
            className="px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)] text-[var(--color-text)] transition-colors disabled:opacity-50 cursor-pointer"
          >
            Mark as Contacted
          </button>
        )}
        {currentStatus !== "LOST" && (
          <button
            type="button"
            disabled={loading}
            onClick={() => updateStatus("LOST")}
            className="px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[#ffebeb] text-[var(--color-error)] transition-colors disabled:opacity-50 cursor-pointer"
          >
            Mark as Lost
          </button>
        )}
        {currentStatus !== "NEW" && (
          <button
            type="button"
            disabled={loading}
            onClick={() => updateStatus("NEW")}
            className="px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)] text-[var(--color-text-secondary)] transition-colors disabled:opacity-50 cursor-pointer"
          >
            Reset to New
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="flex items-center gap-1.5 text-xs text-[var(--color-error)]">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
    </div>
  );
}
