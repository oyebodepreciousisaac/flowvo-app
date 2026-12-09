"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";

interface PrintControlsProps {
  backHref: string;
  invoiceNumber: string;
  documentLabel?: string;
}

export function PrintControls({
  backHref,
  invoiceNumber,
  documentLabel = "Invoice",
}: PrintControlsProps) {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("autoPrint") === "1" || params.get("print") === "true") {
      const timer = setTimeout(() => {
        window.print();
      }, 300);
      return () => clearTimeout(timer);
    }
  }, []);

  return (
    <div className="no-print sticky top-0 z-50 bg-[var(--color-surface)]/95 backdrop-blur border-b border-[var(--color-border)] px-3 sm:px-6 py-2.5 sm:py-3 shadow-sm">
      <div className="max-w-[794px] mx-auto flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:px-0 sm:py-0 rounded-lg border border-[var(--color-border)] sm:border-0 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition-colors shrink-0"
            aria-label={`Back to ${documentLabel}`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden xs:inline sm:inline">Back to {documentLabel}</span>
            <span className="xs:hidden sm:hidden">Back</span>
          </Link>
          <span className="hidden sm:inline text-[var(--color-border)]">|</span>
          <span className="text-xs font-mono font-bold text-[var(--color-text)] truncate">
            {invoiceNumber}
          </span>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-[var(--radius-md)] bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold transition-colors shadow-xs cursor-pointer shrink-0"
        >
          <Printer className="w-3.5 h-3.5" />
          <span className="sm:hidden">Save PDF</span>
          <span className="hidden sm:inline">Print / Save PDF</span>
        </button>
      </div>
    </div>
  );
}
