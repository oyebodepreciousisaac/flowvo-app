"use client";

import React from "react";
import { Sparkles } from "lucide-react";

export function ReplayTutorialCard() {
  return (
    <div className="bg-[var(--color-surface)] rounded-[var(--radius-lg)] border border-[var(--color-border)] shadow-[var(--shadow-card)] p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-9 h-9 rounded-lg bg-[var(--color-primary-subtle)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
          <Sparkles className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-[var(--color-text)]">App Walkthrough</h3>
          <p className="text-xs text-[var(--color-text-muted)]">
            Replay the 4-step Settlevo overview anytime if you want a quick refresher.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent("settlevo:open-tutorial"))}
        className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 h-9 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] hover:bg-[var(--color-border)]/40 text-xs font-semibold text-[var(--color-text)] transition-colors cursor-pointer"
      >
        Replay Tour
      </button>
    </div>
  );
}
