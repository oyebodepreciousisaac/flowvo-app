"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Receipt, Share2, Check } from "lucide-react";
import { NewLeadModal } from "@/app/(app)/leads/NewLeadModal";
import type { ServicePreset } from "@/lib/business-presets";

interface DashboardQuickActionsProps {
  businessSlug: string;
  presets?: ServicePreset[];
}

export function DashboardQuickActions({ businessSlug, presets = [] }: DashboardQuickActionsProps) {
  const [copied, setCopied] = useState(false);

  function handleCopyLink() {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/enquiry/${businessSlug}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <NewLeadModal
        triggerLabel="New Request"
        redirectOnSuccess={true}
        presets={presets}
        triggerClassName="inline-flex items-center justify-center gap-1.5 px-3.5 h-10 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold rounded-[var(--radius-md)] shadow-xs transition-colors cursor-pointer"
      />
      <Link
        href="/invoices/new"
        className="inline-flex items-center justify-center gap-1.5 px-3.5 h-10 bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)] text-[var(--color-text)] border border-[var(--color-border)] text-xs font-semibold rounded-[var(--radius-md)] transition-colors"
      >
        <Receipt className="w-3.5 h-3.5 text-[var(--color-primary)]" />
        <span>Direct Invoice</span>
      </Link>
      <button
        type="button"
        onClick={handleCopyLink}
        className="inline-flex items-center justify-center gap-1.5 px-3 h-10 bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)] text-[var(--color-text-secondary)] border border-[var(--color-border)] text-xs font-medium rounded-[var(--radius-md)] transition-colors cursor-pointer"
        title="Copy customer request link"
      >
        {copied ? (
          <>
            <Check className="w-3.5 h-3.5 text-emerald-600" />
            <span className="text-emerald-600 font-semibold">Link Copied</span>
          </>
        ) : (
          <>
            <Share2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Copy Request Link</span>
          </>
        )}
      </button>
    </div>
  );
}

