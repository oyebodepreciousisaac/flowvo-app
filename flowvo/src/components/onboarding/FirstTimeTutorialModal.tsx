"use client";

import React, { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  FileText,
  Receipt,
  Sparkles,
  Users,
  X,
} from "lucide-react";

const TUTORIAL_STORAGE_PREFIX = "settlevo_tutorial_done";

interface FirstTimeTutorialModalProps {
  businessId?: string;
  isFirstTimeUser?: boolean;
}

interface TutorialStep {
  title: string;
  badge: string;
  description: string;
  tip: string;
  icon: React.ComponentType<{ className?: string }>;
}

const STEPS: TutorialStep[] = [
  {
    badge: "Step 1 of 4 • Overview",
    title: "Welcome to Settlevo",
    description:
      "Run your entire customer flow from one clean screen — no more searching through 200 WhatsApp chats, paper notebooks, or screenshots.",
    tip: "Everything sits in 5 simple tabs: Home, Requests, Quotes, Orders & Work, and Invoices.",
    icon: Sparkles,
  },
  {
    badge: "Step 2 of 4 • Requests",
    title: "Save walk-ins & DMs in seconds",
    description:
      "Share your Request Link in your Instagram or WhatsApp bio, or tap '+ New Request' anytime. Phone number alone works great — customer email is completely optional.",
    tip: "Tap items from your price list (Fashion, Laundry, Trades & more) and write measurements or specs once.",
    icon: Users,
  },
  {
    badge: "Step 3 of 4 • Quotes & Splits",
    title: "Send clear prices & payment splits",
    description:
      "Pick items from your saved price list and send 1 clean quote link by WhatsApp or email. Choose full upfront, pay on completion, or split deposits (like 70/30 or 80/20).",
    tip: "Your customer accepts on their phone with zero login required.",
    icon: FileText,
  },
  {
    badge: "Step 4 of 4 • Work & Money",
    title: "Track work and issue crisp 1-page receipts",
    description:
      "Accepted quotes flow straight into your order board. Customers pay online or by bank transfer, and both of you get clean single-page PDF invoices and receipts.",
    tip: "Load or customize your industry price list anytime under Settings > Catalog.",
    icon: Receipt,
  },
];

export function FirstTimeTutorialModal({
  businessId,
  isFirstTimeUser = false,
}: FirstTimeTutorialModalProps) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  const storageKey = businessId
    ? `${TUTORIAL_STORAGE_PREFIX}_${businessId}`
    : TUTORIAL_STORAGE_PREFIX;

  const dismissTutorial = useCallback(() => {
    setIsOpen(false);
    try {
      localStorage.setItem(storageKey, "1");
      localStorage.setItem(TUTORIAL_STORAGE_PREFIX, "1");
    } catch {
      // Ignore storage failures
    }
    void fetch("/api/business/tutorial-dismiss", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    }).catch(() => {});
  }, [storageKey]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    let autoTimer: number | undefined;
    // Only auto-open once for genuinely brand-new zero-activity accounts landing on /dashboard
    if (isFirstTimeUser && pathname === "/dashboard") {
      try {
        const done =
          localStorage.getItem(storageKey) || localStorage.getItem(TUTORIAL_STORAGE_PREFIX);
        if (!done) {
          autoTimer = window.setTimeout(() => {
            setStepIndex(0);
            setIsOpen(true);
          }, 650);
        }
      } catch {
        // Ignore storage access errors in private mode
      }
    }

    const handleOpen = () => {
      setStepIndex(0);
      setIsOpen(true);
    };
    window.addEventListener("settlevo:open-tutorial", handleOpen);

    return () => {
      if (autoTimer !== undefined) window.clearTimeout(autoTimer);
      window.removeEventListener("settlevo:open-tutorial", handleOpen);
    };
  }, [isFirstTimeUser, pathname, storageKey]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        dismissTutorial();
      } else if (e.key === "ArrowRight") {
        setStepIndex((prev) => Math.min(STEPS.length - 1, prev + 1));
      } else if (e.key === "ArrowLeft") {
        setStepIndex((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, dismissTutorial]);

  if (!isOpen) return null;

  const current = STEPS[stepIndex];
  const Icon = current.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settlevo-tutorial-title"
    >
      <div className="w-full sm:max-w-md bg-[var(--color-surface)] border border-[var(--color-border)] rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom-4 duration-200">
        {/* Top bar */}
        <div className="px-5 pt-5 pb-3 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[var(--color-primary-subtle)] text-[var(--color-primary)]">
            {current.badge}
          </span>
          <button
            type="button"
            onClick={dismissTutorial}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] transition-colors cursor-pointer"
          >
            <span>Skip</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 pb-5 space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[var(--color-primary)] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Icon className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2
                id="settlevo-tutorial-title"
                className="text-lg font-bold tracking-tight text-[var(--color-text)]"
              >
                {current.title}
              </h2>
              <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                {current.description}
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--color-surface-muted)] border border-[var(--color-border)] flex items-start gap-2.5 text-xs text-[var(--color-text-secondary)]">
            <Briefcase className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-0.5" />
            <span>{current.tip}</span>
          </div>

          {/* Step dots */}
          <div className="flex items-center justify-center gap-1.5 pt-1">
            {STEPS.map((step, idx) => (
              <button
                key={step.title}
                type="button"
                onClick={() => setStepIndex(idx)}
                aria-label={`Go to step ${idx + 1}`}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === stepIndex
                    ? "w-6 bg-[var(--color-primary)]"
                    : "w-2 bg-[var(--color-border-strong)] hover:bg-[var(--color-text-muted)]"
                }`}
              />
            ))}
          </div>

          {/* Footer actions */}
          <div className="pt-2 flex items-center justify-between gap-2 border-t border-[var(--color-border)]">
            {isFirst ? (
              <button
                type="button"
                onClick={dismissTutorial}
                className="px-3.5 py-2.5 rounded-xl text-xs font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] transition-colors cursor-pointer"
              >
                Skip tour
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-muted)] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}

            {isLast ? (
              <button
                type="button"
                onClick={dismissTutorial}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Got it, let&apos;s start</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIndex((prev) => Math.min(STEPS.length - 1, prev + 1))}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors cursor-pointer"
              >
                <span>Next</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
