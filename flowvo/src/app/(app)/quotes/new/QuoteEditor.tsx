"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, AlertCircle, Coins, Loader2 } from "lucide-react";
import { formatAmount, getCurrencySymbol, SUPPORTED_CURRENCIES } from "@/lib/currency";
import type { BillingMode, ServicePreset } from "@/lib/business-presets";
import { computeDepositSplit, computeQuoteTotals } from "@/lib/quote-pricing";

interface LeadData {
  id: string;
  customerName: string;
  email: string;
  phone: string;
  serviceType: string;
}

export interface InitialQuoteEditData {
  id: string;
  currency: string;
  lineItems: Array<{
    id: string;
    description: string;
    quantity: number;
    unitPricePence: number;
    lineTotalPence: number;
  }>;
  discountPence: number;
  taxRateBps: number;
  deliveryFeePence: number;
  notes?: string | null;
  billingMode: BillingMode;
  depositPercent?: number;
}

interface QuoteEditorProps {
  lead: LeadData;
  currency?: string;
  presets?: ServicePreset[];
  defaultBillingMode?: BillingMode;
  defaultDepositPercent?: number | null;
  initialQuote?: InitialQuoteEditData;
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

export function QuoteEditor({
  lead,
  currency = "NGN",
  presets = [],
  defaultBillingMode = "ON_COMPLETE",
  defaultDepositPercent = null,
  initialQuote,
}: QuoteEditorProps) {
  const router = useRouter();
  const isEditing = Boolean(initialQuote);

  const [selectedCurrency, setSelectedCurrency] = useState(
    initialQuote?.currency || currency || "NGN"
  );
  const currencySymbol = getCurrencySymbol(selectedCurrency);

  const [items, setItems] = useState<EditableLineItem[]>(() => {
    if (initialQuote && initialQuote.lineItems.length > 0) {
      return initialQuote.lineItems.map((it, idx) => ({
        id: it.id || `item-${idx + 1}`,
        description: it.description,
        quantity: it.quantity,
        unitPriceStr: formatMinorInput(it.unitPricePence),
        unitPricePence: it.unitPricePence,
        lineTotalPence: it.lineTotalPence,
      }));
    }
    return [
      {
        id: "item-1",
        description: lead.serviceType || "",
        quantity: 1,
        unitPriceStr: "",
        unitPricePence: 0,
        lineTotalPence: 0,
      },
    ];
  });

  const [discountStr, setDiscountStr] = useState(() =>
    formatMinorInput(initialQuote?.discountPence || 0)
  );
  const [taxPercentStr, setTaxPercentStr] = useState(() => {
    const bps = initialQuote?.taxRateBps || 0;
    return bps > 0 ? (bps / 100).toString() : "";
  });
  const [deliveryStr, setDeliveryStr] = useState(() =>
    formatMinorInput(initialQuote?.deliveryFeePence || 0)
  );
  const [notes, setNotes] = useState(initialQuote?.notes || "");
  const [billingMode, setBillingMode] = useState<BillingMode>(
    initialQuote?.billingMode || defaultBillingMode
  );
  const [depositPercentStr, setDepositPercentStr] = useState<string>(() => {
    const initialPct =
      initialQuote?.billingMode === "SPLIT"
        ? initialQuote.depositPercent
        : defaultBillingMode === "SPLIT"
        ? defaultDepositPercent
        : null;
    return initialPct && initialPct >= 1 && initialPct <= 99 ? String(initialPct) : "";
  });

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
  const taxRateBps = !isNaN(parsedTaxPct) && parsedTaxPct > 0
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

    if (!lead.email) {
      setErrorMsg("Customer email is missing on this request. Please add an email before creating a quote.");
      return;
    }

    if (items.length === 0) {
      setErrorMsg("Please add at least one line item.");
      return;
    }

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.description.trim()) {
        setErrorMsg(`Item #${i + 1} is missing a description.`);
        return;
      }
      if (it.quantity <= 0) {
        setErrorMsg(`Item #${i + 1} must have a quantity greater than zero.`);
        return;
      }
      if (it.unitPricePence <= 0) {
        setErrorMsg(`Item #${i + 1} must have a unit price.`);
        return;
      }
    }

    if (pricing.total <= 0) {
      setErrorMsg("Quote total must be greater than zero after discounts.");
      return;
    }

    const parsedDepositPct = depositPercentStr.trim() ? parseInt(depositPercentStr.trim(), 10) : NaN;
    if (
      billingMode === "SPLIT" &&
      (isNaN(parsedDepositPct) || parsedDepositPct < 1 || parsedDepositPct > 99)
    ) {
      setErrorMsg("Please enter how much percentage the customer pays upfront (1% to 99%).");
      return;
    }

    setIsSubmitting(true);

    try {
      const endpoint = isEditing ? `/api/quotes/${initialQuote!.id}` : "/api/quotes";
      const method = isEditing ? "PATCH" : "POST";
      const payload = {
        ...(isEditing ? {} : { leadId: lead.id }),
        currency: selectedCurrency,
        lineItems: pricing.lineItems,
        discountPence: pricing.discountPence,
        taxRateBps: pricing.taxRateBps,
        deliveryFeePence: pricing.deliveryFeePence,
        notes: notes.trim() || null,
        billingMode,
        ...(billingMode === "SPLIT" ? { depositPercent: parsedDepositPct } : {}),
      };

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to save quote.");
        return;
      }

      const targetId = isEditing ? initialQuote!.id : data.quoteId;
      router.push(`/quotes/${targetId}`);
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

      {/* Customer Pre-filled details (Read-only) */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-4 sm:p-5 shadow-[var(--shadow-card)] space-y-3">
        <h2 className="text-xs uppercase font-semibold tracking-wider text-[var(--color-text-muted)]">
          Customer Details
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div>
            <span className="block text-[var(--color-text-muted)] mb-0.5">Name</span>
            <span className="font-semibold text-sm text-[var(--color-text)]">{lead.customerName}</span>
          </div>
          <div>
            <span className="block text-[var(--color-text-muted)] mb-0.5">Email</span>
            <span className="font-medium text-[var(--color-text)] break-all">{lead.email}</span>
          </div>
          <div>
            <span className="block text-[var(--color-text-muted)] mb-0.5">Phone</span>
            <span className="font-medium text-[var(--color-text)]">{lead.phone}</span>
          </div>
          <div>
            <span className="block text-[var(--color-text-muted)] mb-0.5">Request</span>
            <span className="font-medium text-[var(--color-text)]">{lead.serviceType}</span>
          </div>
        </div>
      </div>

      {/* Currency Selection Bar */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-4 shadow-[var(--shadow-card)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[var(--color-primary-subtle)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
            <Coins className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-[var(--color-text)] flex items-center gap-2">
              <span>Quote Currency</span>
              <span className="px-2 py-0.5 rounded-full bg-[var(--color-primary-subtle)] text-[var(--color-primary)] font-mono text-[11px] font-semibold">
                {SUPPORTED_CURRENCIES[selectedCurrency]?.flag} {selectedCurrency} ({currencySymbol})
              </span>
            </div>
            <p className="text-[11px] text-[var(--color-text-muted)]">
              Line items, fees, and payment will settle in this currency.
            </p>
          </div>
        </div>

        <select
          aria-label="Quote Currency"
          value={selectedCurrency}
          onChange={(e) => setSelectedCurrency(e.target.value)}
          className="h-10 px-3 text-xs font-semibold bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
        >
          {Object.values(SUPPORTED_CURRENCIES).map((c) => (
            <option key={c.code} value={c.code}>
              {c.flag} {c.code} ({c.symbol}) — {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Line Items Editor */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-4 sm:p-6 shadow-[var(--shadow-card)] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--color-border)]">
          <div>
            <h2 className="text-sm font-semibold text-[var(--color-text)] uppercase tracking-wider">
              Items &amp; Services
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
              Tap a preset from your catalog or add custom rows below.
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

        {/* Dynamic Catalog Presets */}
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
                  placeholder="Item, custom piece, or service description"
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
              className="w-full h-10 px-3 text-xs font-mono rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-border-focus)]"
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
              className="w-full h-10 px-3 text-xs font-mono rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-border-focus)]"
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
              className="w-full h-10 px-3 text-xs font-mono rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-border-focus)]"
            />
          </div>
        </div>

        {/* Notes & Turnaround */}
        <div>
          <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] uppercase mb-1">
            Notes, Timeline &amp; Terms <span className="font-normal lowercase text-[var(--color-text-muted)]">(optional)</span>
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Delivery takes 5–7 working days after payment. Sizing / colors confirmed on acceptance."
            className="w-full p-3 text-xs rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-border-focus)] resize-y"
          />
        </div>

        {/* Per-Quote Payment Timing & Split Deposit */}
        <div className="space-y-3 pt-2 border-t border-[var(--color-border)]">
          <span className="block text-[11px] font-semibold text-[var(--color-text-secondary)] uppercase">
            How should this customer pay?
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => setBillingMode("ON_ACCEPT")}
              className={`text-left p-3 rounded-[var(--radius-md)] border transition-all cursor-pointer ${
                billingMode === "ON_ACCEPT"
                  ? "border-[var(--color-primary)] bg-[var(--color-primary-subtle)] ring-1 ring-[var(--color-primary)]"
                  : "border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)]"
              }`}
            >
              <div className="text-xs font-bold text-[var(--color-text)]">
                Full payment upfront
              </div>
              <div className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">
                Customer pays 100% right when they agree to your quote.
              </div>
            </button>

            <button
              type="button"
              onClick={() => setBillingMode("SPLIT")}
              className={`text-left p-3 rounded-[var(--radius-md)] border transition-all cursor-pointer ${
                billingMode === "SPLIT"
                  ? "border-[var(--color-primary)] bg-[var(--color-primary-subtle)] ring-1 ring-[var(--color-primary)]"
                  : "border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)]"
              }`}
            >
              <div className="text-xs font-bold text-[var(--color-text)]">
                Deposit + Final Balance
              </div>
              <div className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">
                You choose the upfront % (e.g. 80/20 or 70/30). Rest is billed when done.
              </div>
            </button>

            <button
              type="button"
              onClick={() => setBillingMode("ON_COMPLETE")}
              className={`text-left p-3 rounded-[var(--radius-md)] border transition-all cursor-pointer ${
                billingMode === "ON_COMPLETE"
                  ? "border-[var(--color-primary)] bg-[var(--color-primary-subtle)] ring-1 ring-[var(--color-primary)]"
                  : "border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)]"
              }`}
            >
              <div className="text-xs font-bold text-[var(--color-text)]">
                Pay after work is done
              </div>
              <div className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">
                Invoice is created only after you finish the order or job.
              </div>
            </button>
          </div>

          {billingMode === "SPLIT" && (
            <div className="p-3.5 rounded-[var(--radius-md)] border border-[var(--color-primary)]/40 bg-[var(--color-primary-subtle)]/40 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[var(--color-text)]">
                    How much % upfront deposit?
                  </label>
                  <p className="text-[11px] text-[var(--color-text-secondary)]">
                    Type your own percentage (1%–99%) or pick a common split:
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {[50, 70, 80].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setDepositPercentStr(String(pct))}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        depositPercentStr === String(pct)
                          ? "bg-[var(--color-primary)] text-white border-[var(--color-primary)]"
                          : "bg-[var(--color-surface)] text-[var(--color-text-secondary)] border-[var(--color-border)] hover:text-[var(--color-text)]"
                      }`}
                    >
                      {pct}/{100 - pct}
                    </button>
                  ))}
                  <div className="relative w-20">
                    <input
                      type="number"
                      min={1}
                      max={99}
                      step={1}
                      placeholder="e.g. 80"
                      value={depositPercentStr}
                      onChange={(e) => setDepositPercentStr(e.target.value)}
                      className="w-full h-9 pl-2.5 pr-6 text-xs font-mono font-bold rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]"
                    />
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-semibold text-[var(--color-text-muted)]">
                      %
                    </span>
                  </div>
                </div>
              </div>

              {(() => {
                const pct = parseInt(depositPercentStr, 10);
                if (!isNaN(pct) && pct >= 1 && pct <= 99 && pricing.total > 0) {
                  const splitPreview = computeDepositSplit(pricing.total, pct);
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[var(--color-border)] text-xs">
                      <div className="px-3 py-2 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-between">
                        <span className="text-[var(--color-text-secondary)]">
                          Deposit now ({splitPreview.depositPercent}%):
                        </span>
                        <span className="font-mono font-bold text-[var(--color-primary)]">
                          {formatAmount(splitPreview.depositAmount, selectedCurrency)}
                        </span>
                      </div>
                      <div className="px-3 py-2 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-between">
                        <span className="text-[var(--color-text-secondary)]">
                          Balance when done ({splitPreview.balancePercent}%):
                        </span>
                        <span className="font-mono font-bold text-[var(--color-text)]">
                          {formatAmount(splitPreview.balanceAmount, selectedCurrency)}
                        </span>
                      </div>
                    </div>
                  );
                }
                return null;
              })()}
            </div>
          )}
        </div>

        {/* Running Totals Summary */}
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
            <span>Quote Total:</span>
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
          className="inline-flex items-center justify-center gap-2 px-6 h-11 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] active:bg-[var(--color-primary-active)] text-white text-sm font-semibold rounded-[var(--radius-md)] shadow-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
        >
          {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>
            {isSubmitting
              ? isEditing
                ? "Updating quote..."
                : "Saving draft..."
              : isEditing
              ? "Save changes"
              : "Save quote draft"}
          </span>
        </button>
      </div>
    </form>
  );
}
