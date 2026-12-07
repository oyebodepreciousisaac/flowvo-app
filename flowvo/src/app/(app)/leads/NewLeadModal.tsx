"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { X, Plus, AlertCircle, Loader2, CheckCircle2 } from "lucide-react";
import { enqueueOfflineAction } from "@/lib/offline-queue";
import type { ServicePreset } from "@/lib/business-presets";

interface NewLeadModalProps {
  triggerLabel?: string;
  triggerClassName?: string;
  redirectOnSuccess?: boolean;
  presets?: ServicePreset[];
}

export function NewLeadModal({
  triggerLabel = "New Request",
  triggerClassName = "inline-flex items-center justify-center gap-1.5 px-4 h-10 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold rounded-[var(--radius-md)] shadow-xs transition-colors cursor-pointer",
  redirectOnSuccess = false,
  presets = [],
}: NewLeadModalProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [serviceType, setServiceType] = useState("");
  const [description, setDescription] = useState("");
  const [source, setSource] = useState("WhatsApp / DM");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [offlineSavedMsg, setOfflineSavedMsg] = useState<string | null>(null);

  function resetForm() {
    setCustomerName("");
    setPhone("");
    setEmail("");
    setServiceType("");
    setDescription("");
    setSource("WhatsApp / DM");
    setErrorMsg(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    const payload = {
      customerName,
      phone,
      email,
      serviceType,
      description,
      source,
    };

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      enqueueOfflineAction({
        endpoint: "/api/leads",
        method: "POST",
        body: payload,
        label: `New request from ${customerName.trim() || "Customer"}`,
      });
      resetForm();
      setOpen(false);
      setOfflineSavedMsg("Saved offline — will sync automatically when signal returns.");
      window.setTimeout(() => setOfflineSavedMsg(null), 4500);
      setLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.fields) {
          const firstFieldErr = Object.values(data.fields as Record<string, string[]>)
            .flat()
            .find(Boolean);
          setErrorMsg(firstFieldErr || "Please check all required fields.");
        } else {
          setErrorMsg(data.error || "Failed to save customer request.");
        }
        return;
      }

      resetForm();
      setOpen(false);
      if (redirectOnSuccess && data.leadId) {
        router.push(`/leads/${data.leadId}`);
      } else {
        router.refresh();
      }
    } catch {
      enqueueOfflineAction({
        endpoint: "/api/leads",
        method: "POST",
        body: payload,
        label: `New request from ${customerName.trim() || "Customer"}`,
      });
      resetForm();
      setOpen(false);
      setOfflineSavedMsg("Connection dropped — request saved offline to sync automatically.");
      window.setTimeout(() => setOfflineSavedMsg(null), 4500);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={triggerClassName}>
        <Plus className="w-4 h-4 shrink-0" />
        <span>{triggerLabel}</span>
      </button>

      {offlineSavedMsg && (
        <div
          role="status"
          className="fixed bottom-[76px] md:bottom-5 left-3 right-3 md:left-auto md:w-96 z-50 flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-amber-300/70 bg-amber-50 dark:bg-amber-950/80 text-amber-900 dark:text-amber-100 text-xs font-medium shadow-lg"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{offlineSavedMsg}</span>
        </div>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[var(--color-overlay)]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-lead-modal-title"
        >
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-t-2xl sm:rounded-[var(--radius-lg)] w-full max-w-lg shadow-[var(--shadow-modal)] max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)] sticky top-0 bg-[var(--color-surface)] z-10">
              <div>
                <h2 id="new-lead-modal-title" className="text-base font-bold text-[var(--color-text)]">
                  Add Customer Request
                </h2>
                <p className="text-xs text-[var(--color-text-muted)]">
                  Log a DM, WhatsApp message, call, or walk-in customer quickly.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-2 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {errorMsg && (
                <div className="flex items-center gap-2 p-3 text-xs bg-[var(--color-error-bg)] text-[var(--color-error)] rounded-[var(--radius-md)] border border-[#f8b4b4]">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Amaka Okafor"
                  className="w-full h-11 px-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-border-focus)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                    Phone / WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 0803 000 0000"
                    className="w-full h-11 px-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-border-focus)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                    Email <span className="font-normal normal-case text-[var(--color-text-muted)]">(Optional)</span>
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Optional (for email quotes)"
                    className="w-full h-11 px-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-border-focus)]"
                  />
                </div>
              </div>

              {presets.length > 0 && (
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-semibold text-[var(--color-text-muted)] uppercase tracking-wider">
                    Quick-pick from your price list
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {presets.slice(0, 8).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setServiceType(preset.label)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                          serviceType === preset.label
                            ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                            : "border-[var(--color-border)] bg-[var(--color-surface-muted)]/60 text-[var(--color-text-secondary)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                    What do they need? *
                  </label>
                  <input
                    type="text"
                    required
                    value={serviceType}
                    onChange={(e) => setServiceType(e.target.value)}
                    placeholder="e.g. Bespoke Outfit, Wash & Iron..."
                    className="w-full h-11 px-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-border-focus)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                    Channel
                  </label>
                  <select
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    className="w-full h-11 px-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-border-focus)]"
                  >
                    <option value="WhatsApp / DM">WhatsApp / DM</option>
                    <option value="Instagram / TikTok">Instagram / TikTok</option>
                    <option value="Phone Call">Phone Call</option>
                    <option value="Referral">Referral</option>
                    <option value="Walk-in / In-person">Walk-in / In-person</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                  Notes / Specifications *
                </label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Sizes, colors, scope, delivery location, or preferred timeline..."
                  className="w-full p-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-border-focus)] resize-y"
                />
              </div>

              <div className="pt-3 border-t border-[var(--color-border)] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setOpen(false)}
                  className="px-4 h-11 text-xs font-medium rounded-[var(--radius-md)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-muted)] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-1.5 px-5 h-11 text-xs font-semibold rounded-[var(--radius-md)] bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{loading ? "Saving..." : "Save Request"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

