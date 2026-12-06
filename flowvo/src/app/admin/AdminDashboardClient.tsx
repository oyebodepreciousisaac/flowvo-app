"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Briefcase,
  Building2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  FileText,
  Receipt,
  Search,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  BUSINESS_CATEGORY_CONFIGS,
  type BusinessCategory,
} from "@/lib/business-presets";
import {
  calculateMultiCurrencyTotals,
  formatAmount,
} from "@/lib/currency";

export interface AdminUserItem {
  id: string;
  name: string | null;
  email: string;
  createdAt: string;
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
  country: string;
  currency: string;
  businessCategory: string;
  workLabel: string;
  paymentGateway: string;
  paymentsEnabled: boolean;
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
  activities: AdminActivityItem[];
  includeTests: boolean;
  orphanTestCount: number;
}

type AdminTab = "businesses" | "users" | "operations";
type SortMode = "NEWEST" | "HIGHEST_PAID" | "MOST_ACTIVITY" | "NAME_ASC";
type PaymentFilter = "ALL" | "PAID_ONLY" | "ONLINE_ONLY" | "MANUAL_ONLY";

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

export function AdminDashboardClient({
  businesses,
  activities,
  includeTests,
  orphanTestCount,
}: AdminDashboardClientProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>("businesses");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("ALL");
  const [sortMode, setSortMode] = useState<SortMode>("NEWEST");
  const [expandedBizId, setExpandedBizId] = useState<string | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredBusinesses = useMemo(() => {
    const matches = businesses.filter((biz) => {
      if (categoryFilter !== "ALL" && biz.businessCategory !== categoryFilter) {
        return false;
      }

      const isOnline = biz.paymentsEnabled && biz.paymentGateway !== "MANUAL";
      if (paymentFilter === "ONLINE_ONLY" && !isOnline) return false;
      if (paymentFilter === "MANUAL_ONLY" && isOnline) return false;
      if (paymentFilter === "PAID_ONLY" && biz.paidCount === 0) return false;

      if (!normalizedQuery) return true;

      const userMatch = biz.users.some(
        (u) =>
          (u.name || "").toLowerCase().includes(normalizedQuery) ||
          u.email.toLowerCase().includes(normalizedQuery)
      );
      const opMatch = biz.recentOperations.some(
        (op) =>
          op.eventType.toLowerCase().includes(normalizedQuery) ||
          (op.detail || "").toLowerCase().includes(normalizedQuery)
      );

      return (
        biz.name.toLowerCase().includes(normalizedQuery) ||
        biz.email.toLowerCase().includes(normalizedQuery) ||
        biz.slug.toLowerCase().includes(normalizedQuery) ||
        biz.currency.toLowerCase().includes(normalizedQuery) ||
        userMatch ||
        opMatch
      );
    });

    const copy = [...matches];
    copy.sort((a, b) => {
      if (sortMode === "HIGHEST_PAID") {
        const aUsd = calculateMultiCurrencyTotals(a.paidInvoices, "USD").convertedTotal;
        const bUsd = calculateMultiCurrencyTotals(b.paidInvoices, "USD").convertedTotal;
        return bUsd - aUsd;
      }
      if (sortMode === "MOST_ACTIVITY") {
        const aTotal = a.counts.leads + a.counts.quotes + a.counts.jobs + a.counts.invoices;
        const bTotal = b.counts.leads + b.counts.quotes + b.counts.jobs + b.counts.invoices;
        return bTotal - aTotal;
      }
      if (sortMode === "NAME_ASC") {
        return a.name.localeCompare(b.name);
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return copy;
  }, [businesses, categoryFilter, paymentFilter, normalizedQuery, sortMode]);

  // Flat user directory derived directly from filtered businesses
  const userRows = useMemo(() => {
    const rows: Array<{
      user: AdminUserItem;
      business: AdminBusinessItem;
    }> = [];

    for (const biz of filteredBusinesses) {
      for (const user of biz.users) {
        if (
          !normalizedQuery ||
          (user.name || "").toLowerCase().includes(normalizedQuery) ||
          user.email.toLowerCase().includes(normalizedQuery) ||
          biz.name.toLowerCase().includes(normalizedQuery) ||
          biz.slug.toLowerCase().includes(normalizedQuery)
        ) {
          rows.push({ user, business: biz });
        }
      }
    }
    return rows;
  }, [filteredBusinesses, normalizedQuery]);

  const filteredActivities = useMemo(() => {
    const allowedBizIds = new Set(filteredBusinesses.map((b) => b.id));
    return activities.filter((act) => {
      if (!allowedBizIds.has(act.businessId)) return false;
      if (!normalizedQuery) return true;
      return (
        act.businessName.toLowerCase().includes(normalizedQuery) ||
        act.ownerName.toLowerCase().includes(normalizedQuery) ||
        act.eventType.toLowerCase().includes(normalizedQuery) ||
        (act.detail || "").toLowerCase().includes(normalizedQuery)
      );
    });
  }, [activities, filteredBusinesses, normalizedQuery]);

  // Aggregate KPIs across current filtered business scope
  const metrics = useMemo(() => {
    const paidItems: Array<{ total: number; currency: string }> = [];
    const unpaidItems: Array<{ total: number; currency: string }> = [];
    let totalUsers = 0;
    let totalLeads = 0;
    let totalQuotes = 0;
    let totalJobs = 0;
    let totalInvoices = 0;
    let paidInvoiceCount = 0;
    let unpaidInvoiceCount = 0;
    let onlineCheckoutCount = 0;
    const categoryCounts = new Map<string, number>();

    for (const biz of filteredBusinesses) {
      totalUsers += biz.counts.users;
      totalLeads += biz.counts.leads;
      totalQuotes += biz.counts.quotes;
      totalJobs += biz.counts.jobs;
      totalInvoices += biz.counts.invoices;
      paidInvoiceCount += biz.paidCount;
      unpaidInvoiceCount += biz.unpaidCount;
      paidItems.push(...biz.paidInvoices);
      unpaidItems.push(...biz.unpaidInvoices);

      categoryCounts.set(
        biz.businessCategory,
        (categoryCounts.get(biz.businessCategory) ?? 0) + 1
      );
      if (biz.paymentsEnabled && biz.paymentGateway !== "MANUAL") {
        onlineCheckoutCount += 1;
      }
    }

    const paidInUsd = calculateMultiCurrencyTotals(paidItems, "USD");
    const paidInNgn = calculateMultiCurrencyTotals(paidItems, "NGN");
    const unpaidInUsd = calculateMultiCurrencyTotals(unpaidItems, "USD");
    const unpaidInNgn = calculateMultiCurrencyTotals(unpaidItems, "NGN");

    return {
      totalUsers,
      totalLeads,
      totalQuotes,
      totalJobs,
      totalInvoices,
      paidInvoiceCount,
      unpaidInvoiceCount,
      onlineCheckoutCount,
      categoryCounts,
      paidInUsd,
      paidInNgn,
      unpaidInUsd,
      unpaidInNgn,
    };
  }, [filteredBusinesses]);

  const hasActiveFilter =
    Boolean(normalizedQuery) ||
    categoryFilter !== "ALL" ||
    paymentFilter !== "ALL" ||
    sortMode !== "NEWEST";

  return (
    <div className="space-y-6">
      {/* Data Scope Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-xs">
        <div className="flex items-center gap-2 text-[var(--color-text-secondary)]">
          <UserCheck className="w-4 h-4 text-[var(--color-primary)] shrink-0" />
          <span>
            {includeTests ? (
              <>
                Showing <strong>all {businesses.length} workspace rows</strong> (including unlinked test seeds).
              </>
            ) : (
              <>
                Showing <strong>{businesses.length} real registered accounts</strong>
                {orphanTestCount > 0 ? ` (${orphanTestCount} automated test rows hidden)` : ""}.
              </>
            )}
          </span>
        </div>

        {orphanTestCount > 0 && (
          <Link
            href={includeTests ? "/admin" : "/admin?includeTests=1"}
            className="font-semibold text-[var(--color-primary)] hover:underline"
          >
            {includeTests ? "Hide test/unlinked rows" : `Include ${orphanTestCount} test rows`}
          </Link>
        )}
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-2 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            <span>Businesses &amp; Users</span>
            <Building2 className="w-4 h-4 text-[var(--color-primary)]" />
          </div>
          <p className="text-2xl font-bold text-[var(--color-text)]">
            {filteredBusinesses.length}{" "}
            <span className="text-sm font-medium text-[var(--color-text-muted)]">
              {filteredBusinesses.length === 1 ? "business" : "businesses"}
            </span>
          </p>
          <p className="text-xs text-[var(--color-text-secondary)]">
            {metrics.totalUsers} registered {metrics.totalUsers === 1 ? "user" : "users"} ·{" "}
            {metrics.onlineCheckoutCount} online gateway
          </p>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-2 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            <span>Paid Money Volume</span>
            <Wallet className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-[var(--color-text)]">
            {formatAmount(metrics.paidInNgn.convertedTotal, "NGN")}
          </p>
          <p className="text-xs text-[var(--color-text-secondary)]">
            ≈ {formatAmount(metrics.paidInUsd.convertedTotal, "USD")} across{" "}
            {metrics.paidInvoiceCount} paid{" "}
            {metrics.paidInvoiceCount === 1 ? "invoice" : "invoices"}
          </p>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-2 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            <span>Pending / Unpaid</span>
            <TrendingUp className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-[var(--color-text)]">
            {formatAmount(metrics.unpaidInNgn.convertedTotal, "NGN")}
          </p>
          <p className="text-xs text-[var(--color-text-secondary)]">
            ≈ {formatAmount(metrics.unpaidInUsd.convertedTotal, "USD")} across{" "}
            {metrics.unpaidInvoiceCount} open{" "}
            {metrics.unpaidInvoiceCount === 1 ? "invoice" : "invoices"}
          </p>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-2 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            <span>Operations Volume</span>
            <Receipt className="w-4 h-4 text-[var(--color-primary)]" />
          </div>
          <p className="text-2xl font-bold text-[var(--color-text)]">
            {metrics.totalInvoices}{" "}
            <span className="text-sm font-medium text-[var(--color-text-muted)]">invoices</span>
          </p>
          <p className="text-xs text-[var(--color-text-secondary)]">
            {metrics.totalLeads} req · {metrics.totalQuotes} quotes · {metrics.totalJobs} work items
          </p>
        </div>
      </div>

      {/* Native Currency & Category Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-3 shadow-xs">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[var(--color-primary)]" />
            <h2 className="text-sm font-bold text-[var(--color-text)]">
              Paid Volume by Exact Ledger Currency
            </h2>
          </div>
          {metrics.paidInUsd.currencies.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)]">
              No paid invoices in the current filter yet.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {metrics.paidInUsd.currencies.map((code) => (
                <div
                  key={code}
                  className="px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)]"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    {code}
                  </p>
                  <p className="text-sm font-bold text-[var(--color-text)]">
                    {formatAmount(metrics.paidInUsd.byCurrency[code] ?? 0, code)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-3 shadow-xs">
          <div className="flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-[var(--color-primary)]" />
            <h2 className="text-sm font-bold text-[var(--color-text)]">
              Business Category Breakdown
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {(["CUSTOM_ORDERS", "FREELANCE", "TRADES", "GENERAL"] as BusinessCategory[]).map(
              (cat) => (
                <div
                  key={cat}
                  className="px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] flex items-center gap-2"
                >
                  <span className="text-xs font-medium text-[var(--color-text-secondary)]">
                    {getCategoryLabel(cat)}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--color-primary-subtle)] text-[var(--color-primary)] text-xs font-bold">
                    {metrics.categoryCounts.get(cat) ?? 0}
                  </span>
                </div>
              )
            )}
          </div>
        </div>
      </div>

      {/* Standard Search, Filter, & Tab Controls */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-[var(--color-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search user name, business, email, slug, or operation..."
              aria-label="Search platform users, businesses, and operations"
              className="w-full h-10 pl-10 pr-8 text-xs sm:text-sm rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/30"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="md:col-span-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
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
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value as PaymentFilter)}
              aria-label="Filter by payment activity"
              className="w-full h-10 px-3 text-xs rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)]"
            >
              <option value="ALL">All Payment Modes</option>
              <option value="PAID_ONLY">Has Paid Volume (&gt;0)</option>
              <option value="ONLINE_ONLY">Online Checkout Enabled</option>
              <option value="MANUAL_ONLY">Manual Bank Transfer</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              aria-label="Sort results"
              className="w-full h-10 px-3 text-xs rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)]"
            >
              <option value="NEWEST">Newest Joined</option>
              <option value="HIGHEST_PAID">Highest Paid Volume</option>
              <option value="MOST_ACTIVITY">Most Operations</option>
              <option value="NAME_ASC">Name (A–Z)</option>
            </select>
          </div>
        </div>

        {/* Navigation Tabs + Reset */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[var(--color-border)]">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab("businesses")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "businesses"
                  ? "bg-[var(--color-primary)] text-white"
                  : "bg-[var(--color-surface-muted)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Businesses &amp; Revenue ({filteredBusinesses.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("users")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "users"
                  ? "bg-[var(--color-primary)] text-white"
                  : "bg-[var(--color-surface-muted)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Registered Users ({userRows.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("operations")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "operations"
                  ? "bg-[var(--color-primary)] text-white"
                  : "bg-[var(--color-surface-muted)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Operations Feed ({filteredActivities.length})</span>
            </button>
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setCategoryFilter("ALL");
                setPaymentFilter("ALL");
                setSortMode("NEWEST");
              }}
              className="text-xs font-semibold text-[var(--color-primary)] hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: BUSINESSES & REVENUE */}
      {activeTab === "businesses" && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl overflow-hidden shadow-xs">
          {filteredBusinesses.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--color-text-muted)]">
              No businesses match your search or filter criteria.
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-border)]">
              {filteredBusinesses.map((biz) => {
                const bizPaid = calculateMultiCurrencyTotals(biz.paidInvoices, biz.currency);
                const bizUnpaid = calculateMultiCurrencyTotals(biz.unpaidInvoices, biz.currency);
                const owner = biz.users[0];
                const lastOp = biz.recentOperations[0];
                const isExpanded = expandedBizId === biz.id;

                return (
                  <div key={biz.id} className="p-4 sm:px-5 sm:py-4 hover:bg-[var(--color-surface-muted)]/30 transition-colors">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-sm text-[var(--color-text)]">{biz.name}</p>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--color-surface-muted)] border border-[var(--color-border)] text-[var(--color-text-secondary)]">
                            {getCategoryLabel(biz.businessCategory)}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--color-primary-subtle)] text-[var(--color-primary)]">
                            {biz.currency} ·{" "}
                            {biz.paymentsEnabled && biz.paymentGateway !== "MANUAL"
                              ? biz.paymentGateway
                              : "Manual Bank"}
                          </span>
                        </div>

                        <p className="text-xs text-[var(--color-text-secondary)]">
                          Owner:{" "}
                          <strong className="font-semibold text-[var(--color-text)]">
                            {owner?.name || "Unnamed User"}
                          </strong>{" "}
                          ({owner?.email || biz.email}) ·{" "}
                          <span className="font-mono text-[var(--color-text-muted)]">
                            /enquiry/{biz.slug}
                          </span>
                        </p>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--color-text-muted)]">
                          <span className="inline-flex items-center gap-1">
                            <FileText className="w-3 h-3" />
                            {biz.counts.leads} Requests · {biz.counts.quotes} Quotes ·{" "}
                            {biz.counts.jobs} Work · {biz.counts.invoices} Invoices
                          </span>
                          <span>Joined {formatDateShort(biz.createdAt)}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-4 pt-2 lg:pt-0 border-t lg:border-t-0 border-[var(--color-border)]">
                        <div className="text-left lg:text-right">
                          <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                            {formatAmount(bizPaid.convertedTotal, biz.currency)} paid
                          </p>
                          <p className="text-[11px] text-[var(--color-text-muted)]">
                            {bizUnpaid.convertedTotal > 0
                              ? `+${formatAmount(bizUnpaid.convertedTotal, biz.currency)} open`
                              : lastOp
                              ? `Last: ${formatEventLabel(lastOp.eventType)}`
                              : "No operations yet"}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => setExpandedBizId(isExpanded ? null : biz.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] hover:bg-[var(--color-border)]/40 text-xs font-semibold text-[var(--color-text)] cursor-pointer shrink-0"
                        >
                          <span>Operations ({biz.recentOperations.length})</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-3 pt-3 border-t border-[var(--color-border)] space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                          Recent Operations for {biz.name}
                        </p>
                        {biz.recentOperations.length === 0 ? (
                          <p className="text-xs text-[var(--color-text-muted)]">
                            No recorded customer or payment operations yet.
                          </p>
                        ) : (
                          <ul className="space-y-1.5">
                            {biz.recentOperations.map((op) => (
                              <li
                                key={op.id}
                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-3 py-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] text-xs"
                              >
                                <div className="min-w-0">
                                  <span className="font-mono text-[11px] font-semibold text-[var(--color-primary)]">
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

      {/* TAB 2: REGISTERED USERS DIRECTORY */}
      {activeTab === "users" && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl overflow-hidden shadow-xs">
          {userRows.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--color-text-muted)]">
              No registered users match your search criteria.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    <th className="py-3 px-5">User Name &amp; Email</th>
                    <th className="py-3 px-4">Workspace / Business</th>
                    <th className="py-3 px-4">Operations</th>
                    <th className="py-3 px-4 text-right">Money Made</th>
                    <th className="py-3 px-5 text-right">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)] text-sm">
                  {userRows.map(({ user, business }) => {
                    const bizPaid = calculateMultiCurrencyTotals(
                      business.paidInvoices,
                      business.currency
                    );
                    const lastOp = business.recentOperations[0];
                    const opTotal =
                      business.counts.leads +
                      business.counts.quotes +
                      business.counts.jobs +
                      business.counts.invoices;

                    return (
                      <tr
                        key={user.id}
                        className="hover:bg-[var(--color-surface-muted)]/40 transition-colors"
                      >
                        <td className="py-3.5 px-5">
                          <p className="font-semibold text-[var(--color-text)]">
                            {user.name || "Unnamed User"}
                          </p>
                          <p className="text-xs text-[var(--color-text-muted)]">{user.email}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-medium text-xs text-[var(--color-text)]">
                            {business.name}
                          </p>
                          <p className="text-[11px] text-[var(--color-text-muted)]">
                            {getCategoryLabel(business.businessCategory)} · {business.currency}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[var(--color-text-secondary)]">
                          <p className="font-medium">{opTotal} pipeline actions</p>
                          <p className="text-[11px] text-[var(--color-text-muted)] truncate max-w-[220px]">
                            {lastOp ? formatEventLabel(lastOp.eventType) : "Signed up only"}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <p className="font-bold text-emerald-700 dark:text-emerald-400">
                            {formatAmount(bizPaid.convertedTotal, business.currency)}
                          </p>
                          <p className="text-[11px] text-[var(--color-text-muted)]">
                            {business.paidCount} paid inv
                          </p>
                        </td>
                        <td className="py-3.5 px-5 text-right text-xs text-[var(--color-text-muted)] whitespace-nowrap">
                          {formatDateShort(user.createdAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: LIVE OPERATIONS FEED */}
      {activeTab === "operations" && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl overflow-hidden shadow-xs">
          {filteredActivities.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--color-text-muted)]">
              No operations match your current search/filter.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--color-border)]">
              {filteredActivities.map((item) => (
                <li
                  key={item.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 hover:bg-[var(--color-surface-muted)]/30"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[var(--color-text)]">
                        {item.businessName}
                      </span>
                      <span className="text-[11px] text-[var(--color-text-muted)]">
                        ({item.ownerName})
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-[var(--color-primary-subtle)] text-[var(--color-primary)]">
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
    </div>
  );
}
