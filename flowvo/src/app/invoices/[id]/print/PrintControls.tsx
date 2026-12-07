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
    <div className="no-print sticky top-0 z-50 bg-[var(--color-surface)]/95 backdrop-blur border-b border-[var(--color-border)] px-4 sm:px-6 py-3 shadow-sm">
      <div className="max-w-[820px] mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to {documentLabel}</span>
          </Link>
          <span className="text-[var(--color-border)]">|</span>
          <span className="text-xs font-mono font-bold text-[var(--color-text)]">
            {invoiceNumber}
          </span>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-[var(--radius-md)] bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold transition-colors shadow-xs cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print / Save PDF</span>
        </button>
      </div>
    </div>
  );
}
