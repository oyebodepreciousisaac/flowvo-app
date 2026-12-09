"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ChevronDown, ChevronUp, Circle } from "lucide-react";

export interface SetupChecklistStep {
  id: string;
  label: string;
  detail: string;
  href: string;
  done: boolean;
  actionLabel: string;
}

interface SetupChecklistCardProps {
  businessName: string;
  completedCount: number;
  progressPct: number;
  steps: SetupChecklistStep[];
}

export function SetupChecklistCard({
  businessName,
  completedCount,
  progressPct,
  steps,
}: SetupChecklistCardProps) {
  // Compact by default so KPIs and active workflow stay above the fold
  const [expanded, setExpanded] = useState(false);

  function toggleExpanded() {
    setExpanded((prev) => !prev);
  }

  const nextStep = steps.find((step) => !step.done) ?? steps[0];

  return (
    <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-[var(--shadow-card)]">
      {/* Compact 1-Line Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-[var(--color-primary-subtle)] text-[var(--color-primary)] shrink-0">
            {completedCount}/3
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="text-xs sm:text-sm font-bold text-[var(--color-text)] truncate">
                Quick Setup — {businessName}
              </h2>
            </div>
            <div className="mt-1 h-1 w-full max-w-[180px] rounded-full bg-[var(--color-surface-muted)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-300"
                style={{ width: `${Math.max(8, progressPct)}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {nextStep && !nextStep.done && (
            <Link
              href={nextStep.href}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[var(--radius-md)] bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-[11px] font-semibold transition-colors shadow-2xs"
            >
              <span className="truncate max-w-[145px] sm:max-w-none">{nextStep.label}</span>
              <ArrowRight className="w-3 h-3 shrink-0" />
            </Link>
          )}
          <button
            type="button"
            onClick={toggleExpanded}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] hover:bg-[var(--color-surface-muted)] text-[11px] font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text)] cursor-pointer transition-colors"
          >
            <span>{expanded ? "Hide" : "Steps"}</span>
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Slim Expandable 3-Row Checklist */}
      {expanded && (
        <div className="mt-2.5 pt-2.5 border-t border-[var(--color-border)] grid grid-cols-1 md:grid-cols-3 gap-2">
          {steps.map((step) => (
            <Link
              key={step.id}
              href={step.href}
              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-md)] border text-xs transition-colors ${
                step.done
                  ? "border-emerald-200 dark:border-emerald-800/50 bg-[var(--color-success-bg)]/50 text-[var(--color-text-secondary)]"
                  : "border-[var(--color-border)] hover:border-[var(--color-primary)] bg-[var(--color-bg)]"
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {step.done ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" />
                ) : (
                  <Circle className="w-3.5 h-3.5 text-[var(--color-text-muted)] shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--color-text)] truncate">{step.label}</div>
                  <div className="text-[10.5px] text-[var(--color-text-muted)] truncate">
                    {step.detail}
                  </div>
                </div>
              </div>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                  step.done
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
                    : "bg-[var(--color-surface-muted)] text-[var(--color-text-muted)]"
                }`}
              >
                {step.actionLabel}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
