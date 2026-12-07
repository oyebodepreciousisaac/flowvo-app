"use client";

import React, { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle, CheckCircle2, X } from "lucide-react";

const DISMISS_KEY = "settlevo-phone-prompt-dismissed";

function subscribeSessionDismiss(callback: () => void) {
  window.addEventListener("settlevo:phone-prompt-dismissed", callback);
  return () => window.removeEventListener("settlevo:phone-prompt-dismissed", callback);
}

function getSessionDismissed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return sessionStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

interface MissingPhoneBannerProps {
  businessName?: string | null;
}

/**
 * Shown on the dashboard only for older accounts that registered without a
 * phone/WhatsApp number, allowing instant 1-step backfill without navigating away.
 */
export function MissingPhoneBanner({ businessName }: MissingPhoneBannerProps) {
  const router = useRouter();
  const isDismissed = useSyncExternalStore(
    subscribeSessionDismiss,
    getSessionDismissed,
    () => false
  );

  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  if (isDismissed && !saved) {
    return null;
  }

  function handleDismiss() {
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore storage failures
    }
    window.dispatchEvent(new CustomEvent("settlevo:phone-prompt-dismissed"));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmed = phone.trim();
    const digits = trimmed.replace(/\D/g, "");
    if (!trimmed || digits.length < 7 || !/^[+\d\s()-]+$/.test(trimmed)) {
      setError("Enter a valid WhatsApp or phone number (at least 7 digits).");
      return;
    }

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setError("You appear offline right now. Connect to save your WhatsApp number.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/business/phone", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "Could not save your phone number. Please try again.");
        setSaving(false);
        return;
      }

      setSaved(true);
      setSaving(false);
      window.setTimeout(() => {
        router.refresh();
      }, 1000);
    } catch {
      setError("Network error while saving. Please try again.");
      setSaving(false);
    }
  }

  if (saved) {
    return (
      <div
        role="status"
        className="flex items-center gap-3 rounded-[var(--radius-lg)] border border-emerald-200 dark:border-emerald-800/60 bg-[var(--color-success-bg)] px-4 py-3 text-sm text-[var(--color-primary)]"
      >
        <CheckCircle2 className="w-5 h-5 shrink-0" />
        <span className="font-medium">
          WhatsApp number saved! Customers can now reach {businessName || "your business"} from quotes &amp; invoices.
        </span>
      </div>
    );
  }

  return (
    <section
      aria-label="Add business WhatsApp number"
      className="relative rounded-[var(--radius-lg)] border border-emerald-200 dark:border-emerald-800/60 bg-gradient-to-br from-[var(--color-primary-subtle)] via-[var(--color-surface)] to-[var(--color-surface)] p-4 sm:p-5 shadow-[var(--shadow-card)]"
    >
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Remind me later"
        title="Remind me later"
        className="absolute top-3 right-3 p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>

      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pr-6">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--color-primary)]/12 text-[var(--color-primary)] flex items-center justify-center shrink-0">
            <MessageCircle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-[var(--color-text)]">
                Add your WhatsApp number to complete your profile
              </h2>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
                Quick 1-step update
              </span>
            </div>
            <p className="text-xs text-[var(--color-text-secondary)] max-w-xl">
              Your account was created before WhatsApp capture was enabled. Add it once so customers can chat with{" "}
              {businessName || "you"} from quotes &amp; invoices and we can reach you for important alerts.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <input
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              if (error) setError(null);
            }}
            placeholder="e.g. +234 803 000 0000"
            aria-label="Business WhatsApp or phone number"
            className="h-10 px-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] sm:w-56"
          />
          <button
            type="submit"
            disabled={saving}
            className="h-10 px-4 rounded-[var(--radius-md)] bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-bold whitespace-nowrap disabled:opacity-60 cursor-pointer transition-colors"
          >
            {saving ? "Saving..." : "Save WhatsApp"}
          </button>
        </form>
      </div>

      {error && (
        <p role="alert" className="mt-2.5 text-xs font-medium text-[var(--color-error)]">
          {error}
        </p>
      )}
    </section>
  );
}
