"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  MessageSquarePlus,
  Receipt,
  Search,
  Smartphone,
  TrendingUp,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  BUSINESS_CATEGORY_CONFIGS,
  type BusinessCategory,
} from "@/lib/business-presets";
import type { AdminDateRangeKey, AdminTrendPoint } from "@/lib/admin-telemetry";
import { calculateMultiCurrencyTotals, formatAmount } from "@/lib/currency";
import { AdminAnalyticsCharts } from "@/components/admin/AdminAnalyticsCharts";

export type AdminTab = "businesses" | "users" | "operations" | "feedback";
export type FeedbackStatusFilter = "ALL" | "OPEN" | "REVIEWED" | "RESOLVED";
export type FeedbackCategoryFilter = "ALL" | "BUG" | "FEATURE" | "UX" | "GENERAL" | "TESTIMONIAL";

export interface AdminFeedbackItem {
  id: string;
  category: string;
  title: string;
  message: string;
  triggerSource: string;
  pagePath: string | null;
  deviceInfo: string | null;
  status: string;
  adminNotes: string | null;
  resolvedAt: string | null;
  createdAt: string;
  businessName: string;
  businessSlug: string;
  userEmail: string;
  userName: string | null;
}
export type SortMode = "NEWEST" | "HIGHEST_PAID" | "MOST_ACTIVITY" | "NAME_ASC";
export type PaymentFilter =
  | "ALL"
  | "PAID_ONLY"
  | "ONLINE_ONLY"
  | "MANUAL_ONLY"
  | "NEEDS_SETUP";
export type OperationFilter = "ALL" | "PAID" | "FAILURES";

export interface AdminUserItem {
  id: string;
  name: string | null;
  email: string;
  createdAt: string;
}

export interface AdminUserRowItem {
  id: string;
  name: string | null;
  email: string;
  createdAt: string;
  businessId: string;
  businessName: string;
  businessSlug: string;
  businessCategory: string;
  currency: string;
  opsCount: number;
  paidTotal: number;
  paidCount: number;
}

export interface AdminActivityItem {
  id: string;
  businessId: string;
  businessName: string;
  businessSlug: string;
  ownerName: string;
  eventType: string;
  entityType: string;
  status: string;
  detail: string | null;
  occurredAt: string;
}

export interface AdminBusinessItem {
  id: string;
  name: string;
  slug: string;
  email: string;
  phone?: string | null;
  country: string;
  currency: string;
  businessCategory: string;
  workLabel: string;
  paymentGateway: string;
  paymentsEnabled: boolean;
  isPaymentReady: boolean;
  acquisitionSource: string | null;
  onboardingStepSent: number;
  lastOnboardingEmailAt: string | null;
  adminNotes: string | null;
  createdAt: string;
  users: AdminUserItem[];
  counts: {
    users: number;
    leads: number;
    quotes: number;
    jobs: number;
    invoices: number;
  };
  paidInvoices: Array<{ total: number; currency: string }>;
  unpaidInvoices: Array<{ total: number; currency: string }>;
  paidCount: number;
  unpaidCount: number;
  recentOperations: Array<{
    id: string;
    eventType: string;
    entityType: string;
    status: string;
    detail: string | null;
    occurredAt: string;
  }>;
}

interface AdminDashboardClientProps {
  businesses: AdminBusinessItem[];
  users: AdminUserRowItem[];
  activities: AdminActivityItem[];
  feedbackItems: AdminFeedbackItem[];
  metrics: {
    totalBusinesses: number;
    totalUsers: number;
    newSignupsInWindow: number;
    onlineGatewayCount: number;
    paymentReadyCount: number;
    activeOperatingCount: number;
    paidTotalNgn: number;
    paidTotalUsd: number;
    paidCurrencies: Array<{ code: string; amount: number }>;
    paidCount: number;
    unpaidTotalNgn: number;
    unpaidTotalUsd: number;
    unpaidCount: number;
    funnel: {
      leads: number;
      quotes: number;
      jobs: number;
      invoices: number;
      paidInvoices: number;
    };
    activation: {
      registered: number;
      withRequest: number;
      withQuote: number;
      withJob: number;
      withPaid: number;
    };
    acquisitionSources: Array<{ source: string; count: number }>;
    totalFeedbackCount: number;
    openFeedbackCount: number;
    categories: Array<{ category: string; count: number }>;
  };
  trend: AdminTrendPoint[];
  filters: {
    tab: AdminTab;
    range: AdminDateRangeKey;
    rangeLabel: string;
    from: string;
    to: string;
    joinedOnly: boolean;
    q: string;
    category: string;
    payment: PaymentFilter;
    sort: SortMode;
    opFilter: OperationFilter;
    fbStatus: FeedbackStatusFilter;
    fbCategory: FeedbackCategoryFilter;
  };
  pagination: {
    page: number;
    totalPages: number;
    totalItems: number;
    startItem: number;
    endItem: number;
  };
}

const DATE_PRESETS: Array<{ key: AdminDateRangeKey; label: string }> = [
  { key: "all", label: "All Time" },
  { key: "today", label: "Today" },
  { key: "7d", label: "7 Days" },
  { key: "30d", label: "30 Days" },
  { key: "90d", label: "90 Days" },
  { key: "custom", label: "Custom" },
];

function getCategoryLabel(category: string): string {
  const key = category as BusinessCategory;
  return BUSINESS_CATEGORY_CONFIGS[key]?.shortName ?? category;
}

function formatDateShort(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

function formatDateTimeShort(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function formatEventLabel(eventType: string): string {
  return eventType.replace(/\./g, " · ");
}

function formatOnboardingStage(step: number): string {
  if (step >= 3) return "Onboarding: Check-in Done";
  if (step === 2) return "Onboarding: Quote Nudge";
  if (step === 1) return "Onboarding: Request Nudge";
  return "Onboarding: Welcome Only";
}

function csvCell(value: unknown): string {
  const str = String(value ?? "").replace(/"/g, '""');
  return `"${str}"`;
}

export function AdminDashboardClient({
  businesses,
  users,
  activities,
  feedbackItems,
  metrics,
  trend,
  filters,
  pagination,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [searchInput, setSearchInput] = useState(filters.q);
  const [customFrom, setCustomFrom] = useState(filters.from);
  const [customTo, setCustomTo] = useState(filters.to);
  const [showCustomDates, setShowCustomDates] = useState(filters.range === "custom");
  const [expandedBizId, setExpandedBizId] = useState<string | null>(null);
  const [updatingFeedbackId, setUpdatingFeedbackId] = useState<string | null>(null);
  const [feedbackNoteDrafts, setFeedbackNoteDrafts] = useState<Record<string, string>>({});
  const [editingBizNoteId, setEditingBizNoteId] = useState<string | null>(null);
  const [bizNoteDrafts, setBizNoteDrafts] = useState<Record<string, string>>({});
  const [savingBizNoteId, setSavingBizNoteId] = useState<string | null>(null);

  async function handleUpdateFeedback(
    id: string,
    payload: { status?: "OPEN" | "REVIEWED" | "RESOLVED"; adminNotes?: string | null }
  ) {
    setUpdatingFeedbackId(id);
    try {
      const res = await fetch(`/api/admin/feedback/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        router.refresh();
      }
    } finally {
      setUpdatingFeedbackId(null);
    }
  }

  async function handleSaveBusinessAdminNote(id: string, note: string) {
    setSavingBizNoteId(id);
    try {
      const res = await fetch(`/api/admin/businesses/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminNotes: note.trim() || null }),
      });
      if (res.ok) {
        setEditingBizNoteId(null);
        router.refresh();
      }
    } finally {
      setSavingBizNoteId(null);
    }
  }

  function navigateWithParams(
    updates: Partial<{
      tab: AdminTab;
      range: AdminDateRangeKey;
      from: string;
      to: string;
      joinedOnly: boolean;
      q: string;
      category: string;
      payment: PaymentFilter;
      sort: SortMode;
      opFilter: OperationFilter;
      fbStatus: FeedbackStatusFilter;
      fbCategory: FeedbackCategoryFilter;
      page: number;
    }>
  ) {
    const next = {
      tab: updates.tab ?? filters.tab,
      range: updates.range ?? filters.range,
      from: updates.from ?? filters.from,
      to: updates.to ?? filters.to,
      joinedOnly: updates.joinedOnly ?? filters.joinedOnly,
      q: updates.q ?? filters.q,
      category: updates.category ?? filters.category,
      payment: updates.payment ?? filters.payment,
      sort: updates.sort ?? filters.sort,
      opFilter: updates.opFilter ?? filters.opFilter,
      fbStatus: updates.fbStatus ?? filters.fbStatus,
      fbCategory: updates.fbCategory ?? filters.fbCategory,
      page: updates.page ?? 1,
    };

    const params = new URLSearchParams();
    if (next.tab !== "businesses") params.set("tab", next.tab);
    if (next.range !== "all") params.set("range", next.range);
    if (next.range === "custom") {
      if (next.from) params.set("from", next.from);
      if (next.to) params.set("to", next.to);
    }
    if (next.joinedOnly) params.set("joinedOnly", "1");
    if (next.q.trim()) params.set("q", next.q.trim());
    if (next.category !== "ALL") params.set("category", next.category);
    if (next.payment !== "ALL") params.set("payment", next.payment);
    if (next.sort !== "NEWEST") params.set("sort", next.sort);
    if (next.opFilter !== "ALL") params.set("opFilter", next.opFilter);
    if (next.fbStatus !== "ALL") params.set("fbStatus", next.fbStatus);
    if (next.fbCategory !== "ALL") params.set("fbCategory", next.fbCategory);
    if (next.page > 1) params.set("page", String(next.page));

    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `/admin?${qs}` : "/admin");
    });
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    navigateWithParams({ q: searchInput, page: 1 });
  }

  function handleExportCsv() {
    let headers: string[] = [];
    let rows: string[][] = [];

    if (filters.tab === "users") {
      headers = ["Owner Name", "Email", "Business", "Category", "Currency", "Operations", "Paid Amount", "Joined"];
      rows = users.map((u) => [
        u.name || "Unnamed User",
        u.email,
        u.businessName,
        getCategoryLabel(u.businessCategory),
        u.currency,
        String(u.opsCount),
        formatAmount(u.paidTotal, u.currency),
        formatDateShort(u.createdAt),
      ]);
    } else if (filters.tab === "operations") {
      headers = ["Business", "Owner", "Event", "Status", "Detail", "Occurred At"];
      rows = activities.map((a) => [
        a.businessName,
        a.ownerName,
        a.eventType,
        a.status,
        a.detail || a.entityType,
        formatDateTimeShort(a.occurredAt),
      ]);
    } else if (filters.tab === "feedback") {
      headers = ["Status", "Category", "Title", "Message", "Admin Notes", "Resolved At", "Business", "Reporter", "Trigger", "Page", "Device", "Created At"];
      rows = feedbackItems.map((fb) => [
        fb.status,
        fb.category,
        fb.title,
        fb.message,
        fb.adminNotes || "",
        fb.resolvedAt ? formatDateTimeShort(fb.resolvedAt) : "",
        fb.businessName,
        fb.userName || fb.userEmail,
        fb.triggerSource,
        fb.pagePath || "",
        fb.deviceInfo || "",
        formatDateTimeShort(fb.createdAt),
      ]);
    } else {
      headers = ["Business", "Owner", "Email", "Category", "Currency", "Gateway", "Payment Ready", "Source", "Onboarding", "Requests", "Quotes", "Work", "Invoices", "Paid Amount", "Admin Notes", "Joined"];
      rows = businesses.map((b) => {
        const owner = b.users[0];
        const paid = calculateMultiCurrencyTotals(b.paidInvoices, b.currency);
        return [
          b.name,
          owner?.name || "Unnamed User",
          owner?.email || b.email,
          getCategoryLabel(b.businessCategory),
          b.currency,
          b.paymentsEnabled && b.paymentGateway !== "MANUAL" ? b.paymentGateway : "Manual Bank",
          b.isPaymentReady ? "Yes" : "Needs Setup",
          b.acquisitionSource || "Unspecified",
          formatOnboardingStage(b.onboardingStepSent),
          String(b.counts.leads),
          String(b.counts.quotes),
          String(b.counts.jobs),
          String(b.counts.invoices),
          formatAmount(paid.convertedTotal, b.currency),
          b.adminNotes || "",
          formatDateShort(b.createdAt),
        ];
      });
    }

    const csv = [headers.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `settlevo-admin-${filters.tab}-page${pagination.page}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const hasActiveFilters =
    Boolean(filters.q) ||
    filters.range !== "all" ||
    filters.joinedOnly ||
    filters.category !== "ALL" ||
    filters.payment !== "ALL" ||
    filters.sort !== "NEWEST" ||
    filters.opFilter !== "ALL" ||
    filters.fbStatus !== "ALL" ||
    filters.fbCategory !== "ALL";

  return (
    <div className={`space-y-5 sm:space-y-6 transition-opacity ${isPending ? "opacity-75" : "opacity-100"}`}>
      {/* Time & Date Window Controls */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-4 space-y-3 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-secondary)] mr-1">
              <Calendar className="w-3.5 h-3.5 text-[var(--color-success)]" />
              <span>Period:</span>
            </span>
            {DATE_PRESETS.map((preset) => {
              const active = filters.range === preset.key || (preset.key === "custom" && showCustomDates);
              return (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => {
                    if (preset.key === "custom") {
                      setShowCustomDates(true);
                    } else {
                      setShowCustomDates(false);
                      navigateWithParams({ range: preset.key, from: "", to: "", page: 1 });
                    }
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--color-primary)] text-white shadow-2xs"
                      : "bg-[var(--color-surface-muted)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {filters.range !== "all" && (
              <button
                type="button"
                onClick={() => navigateWithParams({ joinedOnly: !filters.joinedOnly, page: 1 })}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  filters.joinedOnly
                    ? "border-[var(--color-primary)] bg-[var(--color-primary-subtle)] text-[var(--color-success)]"
                    : "border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Only accounts joined in period</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] hover:bg-[var(--color-border)]/40 text-xs font-semibold text-[var(--color-text)] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {showCustomDates && (
          <div className="flex flex-wrap items-end gap-3 pt-2 border-t border-[var(--color-border)] text-xs">
            <div>
              <label className="block text-[11px] font-semibold uppercase text-[var(--color-text-muted)] mb-1">
                From Date
              </label>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-[var(--color-text-muted)] mb-1">
                To Date
              </label>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)]"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                navigateWithParams({
                  range: "custom",
                  from: customFrom,
                  to: customTo,
                  page: 1,
                })
              }
              className="h-9 px-4 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white font-semibold cursor-pointer"
            >
              Apply Range
            </button>
          </div>
        )}
      </section>

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-4 sm:p-5 space-y-1.5 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            <span className="truncate">Workspaces &amp; Users</span>
            <Building2 className="w-4 h-4 text-[var(--color-success)] shrink-0" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-[var(--color-text)] font-mono">
            {metrics.totalBusinesses.toLocaleString()}{" "}
            <span className="text-xs sm:text-sm font-sans font-medium text-[var(--color-text-muted)]">
              biz
            </span>
          </p>
          <p className="text-[11px] sm:text-xs text-[var(--color-text-secondary)]">
            {metrics.totalUsers.toLocaleString()} users ·{" "}
            <strong className="text-[var(--color-text)]">{metrics.newSignupsInWindow}</strong> new ({filters.rangeLabel})
          </p>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-4 sm:p-5 space-y-1.5 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            <span className="truncate">Money Made</span>
            <Wallet className="w-4 h-4 text-emerald-500 shrink-0" />
          </div>
          <p className="text-lg sm:text-2xl font-bold text-[var(--color-success)] font-mono truncate">
            {formatAmount(metrics.paidTotalNgn, "NGN")}
          </p>
          <p className="text-[11px] sm:text-xs text-[var(--color-text-secondary)] truncate">
            ≈ {formatAmount(metrics.paidTotalUsd, "USD")} · {metrics.paidCount} paid
          </p>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-4 sm:p-5 space-y-1.5 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            <span className="truncate">Pending / Unpaid</span>
            <TrendingUp className="w-4 h-4 text-amber-500 shrink-0" />
          </div>
          <p className="text-lg sm:text-2xl font-bold text-[var(--color-text)] font-mono truncate">
            {formatAmount(metrics.unpaidTotalNgn, "NGN")}
          </p>
          <p className="text-[11px] sm:text-xs text-[var(--color-text-secondary)] truncate">
            ≈ {formatAmount(metrics.unpaidTotalUsd, "USD")} · {metrics.unpaidCount} open
          </p>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-4 sm:p-5 space-y-1.5 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            <span className="truncate">Operations</span>
            <Receipt className="w-4 h-4 text-[var(--color-success)] shrink-0" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-[var(--color-text)] font-mono">
            {metrics.funnel.invoices.toLocaleString()}{" "}
            <span className="text-xs sm:text-sm font-sans font-medium text-[var(--color-text-muted)]">
              invoices
            </span>
          </p>
          <p className="text-[11px] sm:text-xs text-[var(--color-text-secondary)] truncate">
            {metrics.funnel.leads} req · {metrics.funnel.quotes} quotes · {metrics.funnel.jobs} work
          </p>
        </div>
      </section>

      {/* Currency Strip (only when non-empty) */}
      {metrics.paidCurrencies.length > 0 && (
        <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-4 shadow-xs flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-text-secondary)]">
            <CreditCard className="w-4 h-4 text-[var(--color-success)]" />
            <span>Exact Paid Ledger:</span>
          </span>
          {metrics.paidCurrencies.map((item) => (
            <span
              key={item.code}
              className="px-3 py-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] text-xs font-mono font-bold text-[var(--color-text)]"
            >
              {item.code}: {formatAmount(item.amount, item.code)}
            </span>
          ))}
        </section>
      )}

      {/* Visual Charts & Funnel */}
      <AdminAnalyticsCharts
        trend={trend}
        rangeLabel={filters.rangeLabel}
        funnel={metrics.funnel}
        categories={metrics.categories}
        setupReadiness={{
          totalBusinesses: metrics.totalBusinesses,
          paymentReadyCount: metrics.paymentReadyCount,
          onlineGatewayCount: metrics.onlineGatewayCount,
          activeOperatingCount: metrics.activeOperatingCount,
        }}
      />

      {/* Business Activation & Acquisition Channels ($0 Built-in Growth Telemetry) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--color-text)]">
              Workspace Activation Funnel
            </h3>
            <span className="text-[11px] font-semibold text-[var(--color-text-muted)]">
              Real businesses reaching each step
            </span>
          </div>
          <div className="space-y-2">
            {[
              { label: "Registered", count: metrics.activation.registered },
              { label: "Added >=1 Request", count: metrics.activation.withRequest },
              { label: "Created >=1 Quote", count: metrics.activation.withQuote },
              { label: "Tracked >=1 Work/Job", count: metrics.activation.withJob },
              { label: "Recorded >=1 Paid Invoice", count: metrics.activation.withPaid },
            ].map((step) => {
              const pct =
                metrics.activation.registered > 0
                  ? Math.round((step.count / metrics.activation.registered) * 100)
                  : 0;
              return (
                <div key={step.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[var(--color-text-secondary)]">
                      {step.label}
                    </span>
                    <span className="font-mono font-bold text-[var(--color-text)]">
                      {step.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--color-surface-muted)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--color-primary)] transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--color-text)]">
              Where Businesses Heard About Settlevo
            </h3>
            <span className="text-[11px] font-semibold text-[var(--color-text-muted)]">
              Signup attribution
            </span>
          </div>
          {metrics.acquisitionSources.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)] py-4">
              No signup source data yet.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {metrics.acquisitionSources.map((src) => (
                <div
                  key={src.source}
                  className="px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] flex items-center gap-2 text-xs"
                >
                  <span className="font-semibold text-[var(--color-text)]">{src.source}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--color-primary-subtle)] text-[var(--color-primary)] font-mono font-bold text-[11px]">
                    {src.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Search, Filter & Directory Tabs */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
        <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-5 relative flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--color-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search user name, business, email, slug, or action..."
                aria-label="Search platform users, businesses, and operations"
                className="w-full h-10 pl-10 pr-8 text-xs sm:text-sm rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--color-border-focus)]/30"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    if (filters.q) navigateWithParams({ q: "", page: 1 });
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="h-10 px-4 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold shrink-0 cursor-pointer"
            >
              Search
            </button>
          </div>

          <div className="md:col-span-2">
            <select
              value={filters.category}
              onChange={(e) => navigateWithParams({ category: e.target.value, page: 1 })}
              aria-label="Filter by business category"
              className="w-full h-10 px-3 text-xs rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)]"
            >
              <option value="ALL">All Categories</option>
              <option value="CUSTOM_ORDERS">Custom Orders</option>
              <option value="FREELANCE">Freelance</option>
              <option value="TRADES">Trades</option>
              <option value="GENERAL">General</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={filters.payment}
              onChange={(e) =>
                navigateWithParams({ payment: e.target.value as PaymentFilter, page: 1 })
              }
              aria-label="Filter by payment setup"
              className="w-full h-10 px-3 text-xs rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)]"
            >
              <option value="ALL">All Payment Status</option>
              <option value="PAID_ONLY">Has Paid Volume (&gt;0)</option>
              <option value="ONLINE_ONLY">Online Checkout Enabled</option>
              <option value="MANUAL_ONLY">Manual Bank Only</option>
              <option value="NEEDS_SETUP">Needs Payment Setup</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={filters.sort}
              onChange={(e) =>
                navigateWithParams({ sort: e.target.value as SortMode, page: 1 })
              }
              aria-label="Sort businesses"
              className="w-full h-10 px-3 text-xs rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)]"
            >
              <option value="NEWEST">Newest First</option>
              <option value="HIGHEST_PAID">Highest Paid</option>
              <option value="MOST_ACTIVITY">Most Active</option>
              <option value="NAME_ASC">Name (A–Z)</option>
            </select>
          </div>
        </form>

        {/* Directory Tabs + Reset */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--color-border)]">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => navigateWithParams({ tab: "businesses", page: 1 })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                filters.tab === "businesses"
                  ? "bg-[var(--color-primary)] text-white"
                  : "bg-[var(--color-surface-muted)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Businesses ({metrics.totalBusinesses})</span>
            </button>

            <button
              type="button"
              onClick={() => navigateWithParams({ tab: "users", page: 1 })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                filters.tab === "users"
                  ? "bg-[var(--color-primary)] text-white"
                  : "bg-[var(--color-surface-muted)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Users ({metrics.totalUsers})</span>
            </button>

            <button
              type="button"
              onClick={() => navigateWithParams({ tab: "operations", page: 1 })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                filters.tab === "operations"
                  ? "bg-[var(--color-primary)] text-white"
                  : "bg-[var(--color-surface-muted)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Operations</span>
            </button>

            <button
              type="button"
              onClick={() => navigateWithParams({ tab: "feedback", page: 1 })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                filters.tab === "feedback"
                  ? "bg-[var(--color-primary)] text-white"
                  : "bg-[var(--color-surface-muted)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
              }`}
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>
                Feedback ({metrics.totalFeedbackCount}
                {metrics.openFeedbackCount > 0 ? ` · ${metrics.openFeedbackCount} open` : ""})
              </span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            {filters.tab === "operations" && (
              <div className="inline-flex rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-0.5 text-[11px]">
                {(
                  [
                    { key: "ALL", label: "All" },
                    { key: "PAID", label: "Payments" },
                    { key: "FAILURES", label: "Alerts" },
                  ] as Array<{ key: OperationFilter; label: string }>
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigateWithParams({ opFilter: item.key, page: 1 })}
                    className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                      filters.opFilter === item.key
                        ? "bg-[var(--color-primary)] text-white"
                        : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setShowCustomDates(false);
                  setCustomFrom("");
                  setCustomTo("");
                  startTransition(() => router.push("/admin"));
                }}
                className="text-xs font-semibold text-[var(--color-success)] hover:underline cursor-pointer"
              >
                Reset all
              </button>
            )}
          </div>
        </div>
      </section>

      {/* TAB 1: BUSINESSES & REVENUE */}
      {filters.tab === "businesses" && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl overflow-hidden shadow-xs">
          {businesses.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--color-text-muted)]">
              No registered businesses match the selected filters.
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-border)]">
              {businesses.map((biz) => {
                const bizPaid = calculateMultiCurrencyTotals(biz.paidInvoices, biz.currency);
                const bizUnpaid = calculateMultiCurrencyTotals(biz.unpaidInvoices, biz.currency);
                const owner = biz.users[0];
                const lastOp = biz.recentOperations[0];
                const isExpanded = expandedBizId === biz.id;

                return (
                  <div
                    key={biz.id}
                    className="p-4 sm:px-5 sm:py-4 hover:bg-[var(--color-surface-muted)]/30 transition-colors"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-sm text-[var(--color-text)]">{biz.name}</p>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--color-surface-muted)] border border-[var(--color-border)] text-[var(--color-text-secondary)]">
                            {getCategoryLabel(biz.businessCategory)}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--color-primary-subtle)] text-[var(--color-success)]">
                            {biz.currency} ·{" "}
                            {biz.paymentsEnabled && biz.paymentGateway !== "MANUAL"
                              ? biz.paymentGateway
                              : "Bank Transfer"}
                          </span>
                          {!biz.isPaymentReady && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--color-warning-bg)] text-[var(--color-warning)]">
                              <AlertTriangle className="w-3 h-3" />
                              Needs Payment Setup
                            </span>
                          )}
                          {biz.acquisitionSource && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                              Via: {biz.acquisitionSource}
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text-secondary)]">
                            {formatOnboardingStage(biz.onboardingStepSent)}
                          </span>
                        </div>

                        <p className="text-xs text-[var(--color-text-secondary)] break-words">
                          Owner:{" "}
                          <strong className="font-semibold text-[var(--color-text)]">
                            {owner?.name || "Unnamed User"}
                          </strong>{" "}
                          ({owner?.email || biz.email})
                          {biz.phone ? ` · ${biz.phone}` : ""}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--color-text-muted)]">
                          <span className="inline-flex items-center gap-1">
                            <FileText className="w-3 h-3" />
                            {biz.counts.leads} Req · {biz.counts.quotes} Quotes · {biz.counts.jobs} Work ·{" "}
                            {biz.counts.invoices} Inv
                          </span>
                          <span>Joined {formatDateShort(biz.createdAt)}</span>
                          <a
                            href={`/enquiry/${biz.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-[var(--color-success)] hover:underline"
                          >
                            <span>/enquiry/{biz.slug}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>

                      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-3 pt-2 lg:pt-0 border-t lg:border-t-0 border-[var(--color-border)] shrink-0">
                        <div className="text-left lg:text-right">
                          <p className="text-sm font-bold font-mono text-[var(--color-success)]">
                            {formatAmount(bizPaid.convertedTotal, biz.currency)} paid
                          </p>
                          <p className="text-[11px] text-[var(--color-text-muted)]">
                            {bizUnpaid.convertedTotal > 0
                              ? `${formatAmount(bizUnpaid.convertedTotal, biz.currency)} open`
                              : lastOp
                              ? `Last: ${formatEventLabel(lastOp.eventType)}`
                              : "No operations yet"}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (editingBizNoteId === biz.id) {
                              setEditingBizNoteId(null);
                            } else {
                              setEditingBizNoteId(biz.id);
                              setBizNoteDrafts((prev) => ({
                                ...prev,
                                [biz.id]: prev[biz.id] ?? biz.adminNotes ?? "",
                              }));
                            }
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] hover:bg-[var(--color-surface-muted)] text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text)] cursor-pointer shrink-0"
                        >
                          <span>{biz.adminNotes ? "Edit Note" : "Owner Note"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setExpandedBizId(isExpanded ? null : biz.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] hover:bg-[var(--color-border)]/40 text-xs font-semibold text-[var(--color-text)] cursor-pointer shrink-0"
                        >
                          <span>Activity ({biz.recentOperations.length})</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {biz.adminNotes && editingBizNoteId !== biz.id && (
                      <div className="mt-2.5 px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs text-[var(--color-text-secondary)]">
                        <span className="font-bold text-[var(--color-text)] mr-1.5">Owner Note:</span>
                        <span>{biz.adminNotes}</span>
                      </div>
                    )}

                    {editingBizNoteId === biz.id && (
                      <div className="mt-3 pt-3 border-t border-[var(--color-border)] space-y-2">
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                          Internal Owner Support / Waitlist Note — {biz.name}
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            maxLength={1000}
                            value={bizNoteDrafts[biz.id] ?? biz.adminNotes ?? ""}
                            onChange={(e) =>
                              setBizNoteDrafts((prev) => ({ ...prev, [biz.id]: e.target.value }))
                            }
                            placeholder="e.g. Called owner on WhatsApp, helping verify bank subaccount..."
                            className="flex-1 h-9 px-3 text-xs rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)]"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={savingBizNoteId === biz.id}
                              onClick={() =>
                                void handleSaveBusinessAdminNote(
                                  biz.id,
                                  bizNoteDrafts[biz.id] ?? biz.adminNotes ?? ""
                                )
                              }
                              className="h-9 px-3.5 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              {savingBizNoteId === biz.id ? "Saving..." : "Save Note"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingBizNoteId(null)}
                              className="h-9 px-3 rounded-xl border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-secondary)] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {isExpanded && (
                      <div className="mt-3 pt-3 border-t border-[var(--color-border)] space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                          Latest Operations — {biz.name}
                        </p>
                        {biz.recentOperations.length === 0 ? (
                          <p className="text-xs text-[var(--color-text-muted)]">
                            No operations recorded for this workspace in the active period.
                          </p>
                        ) : (
                          <ul className="space-y-1.5">
                            {biz.recentOperations.map((op) => (
                              <li
                                key={op.id}
                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs"
                              >
                                <div className="min-w-0">
                                  <span
                                    className={`font-mono text-[11px] font-semibold ${
                                      op.status === "FAILURE"
                                        ? "text-[var(--color-error)]"
                                        : "text-[var(--color-success)]"
                                    }`}
                                  >
                                    {op.eventType}
                                  </span>{" "}
                                  <span className="text-[var(--color-text-secondary)]">
                                    — {op.detail || op.entityType}
                                  </span>
                                </div>
                                <span className="text-[11px] text-[var(--color-text-muted)] shrink-0">
                                  {formatDateTimeShort(op.occurredAt)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: REGISTERED USERS (Responsive Cards on Mobile + Crisp Table on Desktop) */}
      {filters.tab === "users" && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl overflow-hidden shadow-xs">
          {users.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--color-text-muted)]">
              No registered users match the selected filters.
            </div>
          ) : (
            <>
              {/* Mobile card list */}
              <div className="md:hidden divide-y divide-[var(--color-border)]">
                {users.map((u) => (
                  <div key={u.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-[var(--color-text)] truncate">
                          {u.name || "Unnamed User"}
                        </p>
                        <p className="text-xs text-[var(--color-text-muted)] break-all">{u.email}</p>
                      </div>
                      <span className="text-xs font-mono font-bold text-[var(--color-success)] shrink-0">
                        {formatAmount(u.paidTotal, u.currency)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-text-secondary)]">
                      <span>
                        {u.businessName} · {getCategoryLabel(u.businessCategory)}
                      </span>
                      <span className="text-[11px] text-[var(--color-text-muted)]">
                        {u.opsCount} ops · Joined {formatDateShort(u.createdAt)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      <th className="py-3 px-5">User Name &amp; Email</th>
                      <th className="py-3 px-4">Workspace</th>
                      <th className="py-3 px-4">Operations</th>
                      <th className="py-3 px-4 text-right">Money Made</th>
                      <th className="py-3 px-5 text-right">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)] text-sm">
                    {users.map((u) => (
                      <tr
                        key={u.id}
                        className="hover:bg-[var(--color-surface-muted)]/40 transition-colors"
                      >
                        <td className="py-3.5 px-5">
                          <p className="font-semibold text-[var(--color-text)]">
                            {u.name || "Unnamed User"}
                          </p>
                          <p className="text-xs text-[var(--color-text-muted)]">{u.email}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-medium text-xs text-[var(--color-text)]">
                            {u.businessName}
                          </p>
                          <p className="text-[11px] text-[var(--color-text-muted)]">
                            {getCategoryLabel(u.businessCategory)} · {u.currency}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[var(--color-text-secondary)]">
                          {u.opsCount} pipeline actions
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono">
                          <p className="font-bold text-[var(--color-success)]">
                            {formatAmount(u.paidTotal, u.currency)}
                          </p>
                          <p className="text-[11px] font-sans text-[var(--color-text-muted)]">
                            {u.paidCount} paid inv
                          </p>
                        </td>
                        <td className="py-3.5 px-5 text-right text-xs text-[var(--color-text-muted)] whitespace-nowrap">
                          {formatDateShort(u.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: OPERATIONS & ALERTS */}
      {filters.tab === "operations" && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl overflow-hidden shadow-xs">
          {activities.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--color-text-muted)]">
              No operations found in the selected time window or filter.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--color-border)]">
              {activities.map((item) => (
                <li
                  key={item.id}
                  className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 hover:bg-[var(--color-surface-muted)]/30"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[var(--color-text)]">
                        {item.businessName}
                      </span>
                      <span className="text-[11px] text-[var(--color-text-muted)]">
                        ({item.ownerName})
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold ${
                          item.status === "FAILURE"
                            ? "bg-[var(--color-error-bg)] text-[var(--color-error)]"
                            : "bg-[var(--color-primary-subtle)] text-[var(--color-success)]"
                        }`}
                      >
                        {item.eventType}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--color-text-secondary)] break-words">
                      {item.detail || item.entityType}
                    </p>
                  </div>
                  <span className="text-[11px] text-[var(--color-text-muted)] shrink-0 whitespace-nowrap">
                    {formatDateTimeShort(item.occurredAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* TAB 4: FEEDBACK & BUG REPORTS */}
      {filters.tab === "feedback" && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl overflow-hidden shadow-xs">
          <div className="px-4 sm:px-5 py-3 border-b border-[var(--color-border)] bg-[var(--color-surface-muted)]/40 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-0.5 text-[11px]">
              {(["ALL", "OPEN", "REVIEWED", "RESOLVED"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => navigateWithParams({ fbStatus: st, page: 1 })}
                  className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                    filters.fbStatus === st
                      ? "bg-[var(--color-primary)] text-white"
                      : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                  }`}
                >
                  {st === "ALL" ? "All Status" : st}
                </button>
              ))}
            </div>

            <select
              value={filters.fbCategory}
              onChange={(e) =>
                navigateWithParams({
                  fbCategory: e.target.value as FeedbackCategoryFilter,
                  page: 1,
                })
              }
              aria-label="Filter feedback by category"
              className="h-8 px-2.5 text-xs rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)]"
            >
              <option value="ALL">All Types</option>
              <option value="BUG">Bugs</option>
              <option value="FEATURE">Features</option>
              <option value="UX">UX</option>
              <option value="TESTIMONIAL">Testimonials</option>
              <option value="GENERAL">General</option>
            </select>
          </div>

          {feedbackItems.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--color-text-muted)]">
              No feedback or bug reports match the selected filters.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--color-border)]">
              {feedbackItems.map((fb) => {
                const draftNote = feedbackNoteDrafts[fb.id] ?? fb.adminNotes ?? "";
                return (
                <li
                  key={fb.id}
                  className="p-4 sm:px-5 sm:py-4 space-y-2.5 hover:bg-[var(--color-surface-muted)]/30"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          fb.category === "BUG"
                            ? "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300"
                            : fb.category === "TESTIMONIAL"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                            : "bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                        }`}
                      >
                        {fb.category}
                      </span>
                      {fb.triggerSource === "SHAKE" && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 text-[10px] font-bold">
                          <Smartphone className="w-3 h-3" />
                          SHAKE
                        </span>
                      )}
                      <span className="text-sm font-bold text-[var(--color-text)]">
                        {fb.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {(["OPEN", "REVIEWED", "RESOLVED"] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={updatingFeedbackId === fb.id}
                          onClick={() => void handleUpdateFeedback(fb.id, { status: st })}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                            fb.status === st
                              ? st === "RESOLVED"
                                ? "bg-emerald-600 border-emerald-600 text-white"
                                : st === "REVIEWED"
                                ? "bg-blue-600 border-blue-600 text-white"
                                : "bg-amber-500 border-amber-500 text-white"
                              : "bg-[var(--color-bg)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm text-[var(--color-text-secondary)] whitespace-pre-wrap">
                    {fb.message}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--color-text-muted)]">
                    <span>
                      From: <strong className="text-[var(--color-text)]">{fb.businessName}</strong> ({fb.userEmail})
                    </span>
                    {fb.pagePath && (
                      <span className="font-mono">Page: {fb.pagePath}</span>
                    )}
                    {fb.deviceInfo && <span>{fb.deviceInfo}</span>}
                    <span>Submitted {formatDateTimeShort(fb.createdAt)}</span>
                    {fb.resolvedAt && (
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        Resolved {formatDateTimeShort(fb.resolvedAt)}
                      </span>
                    )}
                  </div>

                  <div className="pt-1.5 flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      maxLength={1000}
                      value={draftNote}
                      onChange={(e) =>
                        setFeedbackNoteDrafts((prev) => ({ ...prev, [fb.id]: e.target.value }))
                      }
                      placeholder="Add internal triage / resolution note..."
                      className="flex-1 h-8 px-3 text-xs rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)]"
                    />
                    <button
                      type="button"
                      disabled={updatingFeedbackId === fb.id}
                      onClick={() =>
                        void handleUpdateFeedback(fb.id, {
                          adminNotes: draftNote.trim() || null,
                        })
                      }
                      className="h-8 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] hover:bg-[var(--color-border)]/40 text-[11px] font-semibold text-[var(--color-text)] cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      Save Note
                    </button>
                  </div>
                </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* Scalable Pagination Bar */}
      {pagination.totalItems > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] text-xs">
          <span className="text-[var(--color-text-secondary)]">
            Showing{" "}
            <strong className="text-[var(--color-text)] font-mono">
              {pagination.startItem}–{pagination.endItem}
            </strong>{" "}
            of{" "}
            <strong className="text-[var(--color-text)] font-mono">
              {pagination.totalItems.toLocaleString()}
            </strong>{" "}
            {filters.tab}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1 || isPending}
              onClick={() => navigateWithParams({ page: pagination.page - 1 })}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] hover:bg-[var(--color-border)]/40 font-semibold text-[var(--color-text)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>
            <span className="font-mono font-semibold text-[var(--color-text-secondary)] px-1">
              Page {pagination.page} / {pagination.totalPages}
            </span>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages || isPending}
              onClick={() => navigateWithParams({ page: pagination.page + 1 })}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] hover:bg-[var(--color-border)]/40 font-semibold text-[var(--color-text)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
