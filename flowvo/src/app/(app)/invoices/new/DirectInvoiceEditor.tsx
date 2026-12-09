"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, AlertCircle, Coins, Loader2 } from "lucide-react";
import { formatAmount, getCurrencySymbol, SUPPORTED_CURRENCIES } from "@/lib/currency";
import type { ServicePreset } from "@/lib/business-presets";
import { computeQuoteTotals } from "@/lib/quote-pricing";

export interface RecentCustomerOption {
  customerName: string;
  customerEmail: string;
}

export interface DuplicateInvoicePrefill {
  customerName: string;
  customerEmail: string;
  currency: string;
  lineItems: Array<{ description: string; quantity: number; unitPricePence: number }>;
  discountPence: number;
  taxRateBps: number;
  deliveryFeePence: number;
  notes: string | null;
}

interface DirectInvoiceEditorProps {
  currency?: string;
  presets?: ServicePreset[];
  initialLead?: {
    id: string;
    customerName: string;
    email: string;
    serviceType?: string;
  } | null;
  recentCustomers?: RecentCustomerOption[];
  initialDuplicate?: DuplicateInvoicePrefill | null;
}

interface EditableLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPriceStr: string;
  unitPricePence: number;
  lineTotalPence: number;
}

function parsePence(val: string): number {
  const clean = val.replace(/[^0-9.]/g, "");
  const num = parseFloat(clean);
  if (isNaN(num) || num < 0) return 0;
  return Math.round(num * 100);
}

function formatMinorInput(minor: number): string {
  if (!minor) return "";
  return (minor / 100).toString();
}

export function DirectInvoiceEditor({
  currency = "NGN",
  presets = [],
  initialLead,
  recentCustomers = [],
  initialDuplicate = null,
}: DirectInvoiceEditorProps) {
  const router = useRouter();

  const [customerName, setCustomerName] = useState(
    initialDuplicate?.customerName || initialLead?.customerName || ""
  );
  const [customerEmail, setCustomerEmail] = useState(
    initialDuplicate?.customerEmail || initialLead?.email || ""
  );
  const [selectedCurrency, setSelectedCurrency] = useState(
    initialDuplicate?.currency || currency || "NGN"
  );
  const [dueDays, setDueDays] = useState<number>(14);
  const currencySymbol = getCurrencySymbol(selectedCurrency);

  const [items, setItems] = useState<EditableLineItem[]>(() => {
    if (initialDuplicate && initialDuplicate.lineItems.length > 0) {
      return initialDuplicate.lineItems.map((it, idx) => {
        const qty = Math.max(0, Number(it.quantity || 1));
        const unitPence = Math.max(0, Math.round(Number(it.unitPricePence || 0)));
        return {
          id: `dup-item-${idx + 1}`,
          description: it.description,
          quantity: qty,
          unitPriceStr: formatMinorInput(unitPence),
          unitPricePence: unitPence,
          lineTotalPence: Math.round(qty * unitPence),
        };
      });
    }
    return [
      {
        id: "item-1",
        description: initialLead?.serviceType || "",
        quantity: 1,
        unitPriceStr: "",
        unitPricePence: 0,
        lineTotalPence: 0,
      },
    ];
  });

  const [discountStr, setDiscountStr] = useState(
    initialDuplicate?.discountPence ? formatMinorInput(initialDuplicate.discountPence) : ""
  );
  const [taxPercentStr, setTaxPercentStr] = useState(
    initialDuplicate?.taxRateBps ? (initialDuplicate.taxRateBps / 100).toString() : ""
  );
  const [deliveryStr, setDeliveryStr] = useState(
    initialDuplicate?.deliveryFeePence ? formatMinorInput(initialDuplicate.deliveryFeePence) : ""
  );
  const [notes, setNotes] = useState(initialDuplicate?.notes || "");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  function applyPreset(preset: ServicePreset) {
    const pence = Math.max(0, Math.round(preset.unitPricePence));
    setItems((prev) => [
      ...prev,
      {
        id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        description: preset.description || preset.label,
        quantity: 1,
        unitPriceStr: formatMinorInput(pence),
        unitPricePence: pence,
        lineTotalPence: pence,
      },
    ]);
  }

  function updateItem(
    id: string,
    field: "description" | "quantity" | "unitPriceStr",
    value: string | number
  ) {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next = { ...item, [field]: value };

        if (field === "quantity") {
          const qty = typeof value === "number" ? value : parseFloat(value as string) || 0;
          next.quantity = qty >= 0 ? qty : 0;
          next.lineTotalPence = Math.round(next.quantity * next.unitPricePence);
        } else if (field === "unitPriceStr") {
          const pence = parsePence(value as string);
          next.unitPricePence = pence;
          next.lineTotalPence = Math.round(next.quantity * pence);
        }

        return next;
      })
    );
  }

  function addItem() {
    setItems((prev) => [
      ...prev,
      {
        id: `item-${Date.now()}`,
        description: "",
        quantity: 1,
        unitPriceStr: "",
        unitPricePence: 0,
        lineTotalPence: 0,
      },
    ]);
  }

  function removeItem(id: string) {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  const discountPence = parsePence(discountStr);
  const parsedTaxPct = parseFloat(taxPercentStr.replace(/[^0-9.]/g, ""));
  const taxRateBps =
    !isNaN(parsedTaxPct) && parsedTaxPct > 0
      ? Math.min(10000, Math.round(parsedTaxPct * 100))
      : 0;
  const deliveryFeePence = parsePence(deliveryStr);

  const pricing = computeQuoteTotals({
    lineItems: items.map((it) => ({
      id: it.id,
      description: it.description,
      quantity: it.quantity,
      unitPricePence: it.unitPricePence,
    })),
    discountPence,
    taxRateBps,
    deliveryFeePence,
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (customerName.trim().length < 2) {
      setErrorMsg("Please enter the customer name.");
      return;
    }
    const trimmedEmail = customerEmail.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg("Please enter a valid customer email address or leave it blank.");
      return;
    }

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.description.trim()) {
        setErrorMsg(`Item #${i + 1} is missing a description.`);
        return;
      }
      if (it.quantity <= 0 || it.unitPricePence <= 0) {
        setErrorMsg(`Item #${i + 1} must have quantity and price greater than zero.`);
        return;
      }
    }

    if (pricing.total <= 0) {
      setErrorMsg("Invoice total must be greater than zero.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: initialLead?.id || null,
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          currency: selectedCurrency,
          lineItems: pricing.lineItems,
          discountPence: pricing.discountPence,
          taxRateBps: pricing.taxRateBps,
          deliveryFeePence: pricing.deliveryFeePence,
          notes: notes.trim() || null,
          dueDays,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to create invoice.");
        return;
      }

      router.push(`/invoices/${data.invoiceId}`);
      router.refresh();
    } catch {
      setErrorMsg("A network error occurred. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {errorMsg && (
        <div className="flex items-center gap-2 p-3 text-xs bg-[var(--color-error-bg)] text-[var(--color-error)] rounded-[var(--radius-md)] border border-[#f8b4b4]">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Customer & Terms */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-4 sm:p-5 shadow-[var(--shadow-card)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-xs uppercase font-semibold tracking-wider text-[var(--color-text-muted)]">
            Customer &amp; Payment Terms
          </h2>
          {recentCustomers.length > 0 && (
            <select
              aria-label="Fill from repeat customer"
              defaultValue=""
              onChange={(e) => {
                const idx = Number(e.target.value);
                const chosen = recentCustomers[idx];
                if (chosen) {
                  setCustomerName(chosen.customerName);
                  setCustomerEmail(chosen.customerEmail);
                }
              }}
              className="h-9 px-2.5 text-xs font-medium rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] text-[var(--color-text)] max-w-full sm:max-w-[240px]"
            >
              <option value="">Repeat customer quick-fill…</option>
              {recentCustomers.map((c, idx) => (
                <option key={`${c.customerName}-${idx}`} value={idx}>
                  {c.customerName}
                  {c.customerEmail ? ` (${c.customerEmail})` : ""}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase mb-1">
              Customer Name *
            </label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g. Chinedu Eze"
              className="w-full h-11 px-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-border-focus)]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase mb-1">
              Customer Email <span className="font-normal normal-case text-[var(--color-text-muted)]">(Optional)</span>
            </label>
            <input
              type="email"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              placeholder="Optional — needed only to email invoice"
              className="w-full h-11 px-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-border-focus)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase mb-1">
              Payment Due
            </label>
            <select
              value={dueDays}
              onChange={(e) => setDueDays(Number(e.target.value))}
              className="w-full h-11 px-3 text-xs font-semibold rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value={0}>Due immediately (on receipt)</option>
              <option value={7}>Due in 7 days</option>
              <option value={14}>Due in 14 days</option>
              <option value={30}>Due in 30 days</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase mb-1">
              Currency
            </label>
            <div className="relative">
              <select
                value={selectedCurrency}
                onChange={(e) => setSelectedCurrency(e.target.value)}
                className="w-full h-11 px-3 text-xs font-semibold rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                {Object.values(SUPPORTED_CURRENCIES).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.code} ({c.symbol}) — {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Line Items */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-4 sm:p-6 shadow-[var(--shadow-card)] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--color-border)]">
          <div>
            <h2 className="text-sm font-semibold text-[var(--color-text)] uppercase tracking-wider flex items-center gap-2">
              <Coins className="w-4 h-4 text-[var(--color-primary)]" />
              <span>Invoice Line Items</span>
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
              Tap a preset from your catalog or enter items manually.
            </p>
          </div>
          <button
            type="button"
            onClick={addItem}
            className="inline-flex items-center gap-1.5 px-3.5 h-9 text-xs font-semibold rounded-[var(--radius-md)] border border-[var(--color-border)] text-[var(--color-primary)] bg-[var(--color-primary-subtle)] hover:bg-[#d6ece7] transition-colors self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add row</span>
          </button>
        </div>

        {presets.length > 0 && (
          <div className="space-y-1.5 p-3 rounded-[var(--radius-md)] bg-[var(--color-surface-muted)]/60 border border-[var(--color-border)]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block">
              Quick Add from Your Catalog:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-primary-subtle)] hover:text-[var(--color-primary)] transition-colors cursor-pointer shadow-2xs"
                >
                  <span>+ {preset.label}</span>
                  <span className="text-[10px] text-[var(--color-text-muted)] font-mono">
                    {formatAmount(preset.unitPricePence, selectedCurrency)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-3 rounded-[var(--radius-md)] bg-[var(--color-surface-muted)] border border-[var(--color-border)]"
            >
              <div className="flex-1 w-full">
                <label className="block sm:hidden text-[10px] font-semibold text-[var(--color-text-muted)] uppercase mb-1">
                  Description
                </label>
                <input
                  type="text"
                  required
                  placeholder="Item or service description"
                  value={item.description}
                  onChange={(e) => updateItem(item.id, "description", e.target.value)}
                  className="w-full h-10 px-3 text-xs rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-border-focus)]"
                />
              </div>

              <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
                <div className="sm:w-20">
                  <label className="block sm:hidden text-[10px] font-semibold text-[var(--color-text-muted)] uppercase mb-1">
                    Qty
                  </label>
                  <input
                    type="number"
                    min="0.1"
                    step="any"
                    required
                    placeholder="1"
                    value={item.quantity || ""}
                    onChange={(e) => updateItem(item.id, "quantity", parseFloat(e.target.value) || 0)}
                    className="w-full h-10 px-2 text-xs text-center rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-border-focus)]"
                  />
                </div>

                <div className="sm:w-36">
                  <label className="block sm:hidden text-[10px] font-semibold text-[var(--color-text-muted)] uppercase mb-1">
                    Unit Price
                  </label>
                  <div className="flex items-center rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] focus-within:border-[var(--color-border-focus)] overflow-hidden">
                    <span className="inline-flex items-center justify-center px-2.5 h-10 bg-[var(--color-surface-muted)] border-r border-[var(--color-border)] text-xs text-[var(--color-text-secondary)] font-mono select-none shrink-0">
                      {currencySymbol}
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      placeholder="0.00"
                      value={item.unitPriceStr}
                      onChange={(e) => updateItem(item.id, "unitPriceStr", e.target.value)}
                      className="w-full h-10 px-2 text-xs text-right font-mono bg-transparent text-[var(--color-text)] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="w-full sm:w-auto flex items-center justify-between sm:justify-end gap-2 pt-1 sm:pt-0">
                <span className="font-mono font-semibold text-xs text-[var(--color-text)] sm:min-w-[84px] text-right">
                  {formatAmount(item.lineTotalPence, selectedCurrency)}
                </span>
                <button
                  type="button"
                  disabled={items.length <= 1}
                  onClick={() => removeItem(item.id)}
                  title="Remove item"
                  className="p-2 text-[var(--color-text-muted)] hover:text-[var(--color-error)] disabled:opacity-20 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Discount, Tax %, Delivery Fee */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[var(--color-border)]">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] uppercase mb-1">
              Discount ({currencySymbol})
            </label>
            <input
              type="text"
              inputMode="decimal"
              placeholder="0.00"
              value={discountStr}
              onChange={(e) => setDiscountStr(e.target.value)}
              className="w-full h-10 px-3 text-xs font-mono rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] uppercase mb-1">
              Tax / VAT (%)
            </label>
            <input
              type="text"
              inputMode="decimal"
              placeholder="0"
              value={taxPercentStr}
              onChange={(e) => setTaxPercentStr(e.target.value)}
              className="w-full h-10 px-3 text-xs font-mono rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] uppercase mb-1">
              Delivery / Shipping ({currencySymbol})
            </label>
            <input
              type="text"
              inputMode="decimal"
              placeholder="0.00"
              value={deliveryStr}
              onChange={(e) => setDeliveryStr(e.target.value)}
              className="w-full h-10 px-3 text-xs font-mono rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] uppercase mb-1">
            Notes &amp; Payment Terms <span className="font-normal lowercase text-[var(--color-text-muted)]">(optional)</span>
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Thank you for your order. Delivery scheduled upon payment confirmation."
            className="w-full p-3 text-xs rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] resize-y"
          />
        </div>

        {/* Running Totals */}
        <div className="pt-4 border-t border-[var(--color-border)] flex flex-col items-end gap-1.5 text-xs">
          <div className="flex items-center justify-between w-full sm:w-72 text-[var(--color-text-secondary)]">
            <span>Subtotal:</span>
            <span className="font-mono font-semibold text-[var(--color-text)]">
              {formatAmount(pricing.subtotal, selectedCurrency)}
            </span>
          </div>
          {pricing.discountPence > 0 && (
            <div className="flex items-center justify-between w-full sm:w-72 text-[var(--color-primary)]">
              <span>Discount:</span>
              <span className="font-mono font-semibold">
                -{formatAmount(pricing.discountPence, selectedCurrency)}
              </span>
            </div>
          )}
          {pricing.taxPence > 0 && (
            <div className="flex items-center justify-between w-full sm:w-72 text-[var(--color-text-secondary)]">
              <span>Tax ({(pricing.taxRateBps / 100).toFixed(pricing.taxRateBps % 100 === 0 ? 0 : 1)}%):</span>
              <span className="font-mono font-semibold text-[var(--color-text)]">
                {formatAmount(pricing.taxPence, selectedCurrency)}
              </span>
            </div>
          )}
          {pricing.deliveryFeePence > 0 && (
            <div className="flex items-center justify-between w-full sm:w-72 text-[var(--color-text-secondary)]">
              <span>Delivery / Shipping:</span>
              <span className="font-mono font-semibold text-[var(--color-text)]">
                {formatAmount(pricing.deliveryFeePence, selectedCurrency)}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between w-full sm:w-72 pt-2 border-t border-[var(--color-border)] text-base font-bold text-[var(--color-text)]">
            <span>Invoice Total:</span>
            <span className="font-mono text-lg text-[var(--color-primary)]">
              {formatAmount(pricing.total, selectedCurrency)}
            </span>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={() => router.back()}
          className="px-4 h-11 text-xs font-semibold rounded-[var(--radius-md)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-muted)] transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center justify-center gap-2 px-6 h-11 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-sm font-semibold rounded-[var(--radius-md)] shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
        >
          {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{isSubmitting ? "Creating invoice..." : "Create Draft Invoice"}</span>
        </button>
      </div>
    </form>
  );
}

