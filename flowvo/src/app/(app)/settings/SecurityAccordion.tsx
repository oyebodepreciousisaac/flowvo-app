"use client";

import React, { useState } from "react";
import { ChevronDown, Lock } from "lucide-react";
import { ChangePasswordForm } from "./ChangePasswordForm";

export function SecurityAccordion() {
  const [open, setOpen] = useState(false);

  return (
    <div className="bg-[var(--color-surface)] rounded-[var(--radius-lg)] border border-[var(--color-border)] shadow-[var(--shadow-card)] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-3 px-4 sm:px-6 py-4 text-left hover:bg-[var(--color-surface-muted)]/50 transition-colors cursor-pointer"
        aria-expanded={open}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[var(--color-surface-muted)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[var(--color-text)]">Account Security</h2>
            <p className="text-xs text-[var(--color-text-muted)] truncate">
              Update your account login password
            </p>
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-[var(--color-text-muted)] shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="px-4 sm:px-6 pb-6 pt-2 border-t border-[var(--color-border)]">
          <ChangePasswordForm />
        </div>
      )}
    </div>
  );
}

