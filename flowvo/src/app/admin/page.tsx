import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getPlatformAdminSession, isPlatformAdminEmail } from "@/lib/platform-admin";
import {
  ADMIN_PAGE_SIZES,
  buildPlatformTrendSeries,
  buildRealBusinessBaseWhere,
  clampPage,
  parseAdminDateRange,
} from "@/lib/admin-telemetry";
import { calculateMultiCurrencyTotals } from "@/lib/currency";
import { SettlevoLogo } from "@/components/brand/SettlevoLogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { AdminLogoutButton } from "./AdminLogoutButton";
import {
  AdminDashboardClient,
  type AdminActivityItem,
  type AdminBusinessItem,
  type AdminTab,
  type AdminUserRowItem,
  type OperationFilter,
  type PaymentFilter,
  type SortMode,
} from "./AdminDashboardClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Platform Owner Console — Settlevo",
  description:
    "Platform analytics, revenue telemetry, user directory, and live operations monitoring for Settlevo.",
};

interface SearchParamsShape {
  tab?: string;
  range?: string;
  from?: string;
  to?: string;
  joinedOnly?: string;
  q?: string;
  category?: string;
  payment?: string;
  sort?: string;
  opFilter?: string;
  page?: string;
}

function normalizeTab(raw?: string): AdminTab {
  if (raw === "users" || raw === "operations") return raw;
  return "businesses";
}

function normalizeCategory(raw?: string): string {
  if (raw === "CUSTOM_ORDERS" || raw === "FREELANCE" || raw === "TRADES" || raw === "GENERAL") {
    return raw;
  }
  return "ALL";
}

function normalizePaymentFilter(raw?: string): PaymentFilter {
  if (
    raw === "PAID_ONLY" ||
    raw === "ONLINE_ONLY" ||
    raw === "MANUAL_ONLY" ||
    raw === "NEEDS_SETUP"
  ) {
    return raw;
  }
  return "ALL";
}

function normalizeSort(raw?: string): SortMode {
  if (raw === "HIGHEST_PAID" || raw === "MOST_ACTIVITY" || raw === "NAME_ASC") {
    return raw;
  }
  return "NEWEST";
}

function normalizeOpFilter(raw?: string): OperationFilter {
  if (raw === "PAID" || raw === "FAILURES") return raw;
  return "ALL";
}

export default async function PlatformAdminPage({
  searchParams,
}: {
  searchParams?: Promise<SearchParamsShape>;
}) {
  const adminSession = await getPlatformAdminSession();
  const authorizedViaAdminLogin = Boolean(adminSession?.username);

  const tenantSession = authorizedViaAdminLogin ? null : await getCurrentSession();
  const authorizedViaOwnerEmail = Boolean(
    tenantSession && isPlatformAdminEmail(tenantSession.user.email)
  );

  if (!authorizedViaAdminLogin && !authorizedViaOwnerEmail) {
    redirect("/admin/login");
  }

  const sp = (searchParams ? await searchParams : {}) as SearchParamsShape;

  const activeTab = normalizeTab(sp.tab);
  const dateRange = parseAdminDateRange({
    range: sp.range,
    from: sp.from,
    to: sp.to,
  });
  const joinedOnly = sp.joinedOnly === "1";
  const searchQuery = (sp.q || "").trim();
  const categoryFilter = normalizeCategory(sp.category);
  const paymentFilter = normalizePaymentFilter(sp.payment);
  const sortMode = normalizeSort(sp.sort);
  const opFilter = normalizeOpFilter(sp.opFilter);

  const signedInActor = adminSession?.username
    ? `admin:${adminSession.username}`
    : tenantSession?.user.email ?? "owner";

  const baseRealWhere = buildRealBusinessBaseWhere();
  const createdRangeFilter =
    dateRange.startDate || dateRange.endDate
      ? {
          ...(dateRange.startDate ? { gte: dateRange.startDate } : {}),
          ...(dateRange.endDate ? { lte: dateRange.endDate } : {}),
        }
      : undefined;

  const filteredBusinessWhere = {
    ...baseRealWhere,
    ...(categoryFilter !== "ALL" ? { businessCategory: categoryFilter } : {}),
    ...(paymentFilter === "ONLINE_ONLY"
      ? { paymentsEnabled: true, paymentGateway: { not: "MANUAL" } }
      : paymentFilter === "MANUAL_ONLY"
      ? { OR: [{ paymentsEnabled: false }, { paymentGateway: "MANUAL" }] }
      : paymentFilter === "NEEDS_SETUP"
      ? {
          paymentsEnabled: false,
          bankAccountNumber: null,
          paymentDetails: null,
          paystackSubaccountCode: null,
        }
      : {}),
    ...(joinedOnly && createdRangeFilter ? { createdAt: createdRangeFilter } : {}),
    ...(searchQuery
      ? {
          OR: [
            { name: { contains: searchQuery, mode: "insensitive" as const } },
            { email: { contains: searchQuery, mode: "insensitive" as const } },
            { slug: { contains: searchQuery, mode: "insensitive" as const } },
            {
              users: {
                some: {
                  OR: [
                    { name: { contains: searchQuery, mode: "insensitive" as const } },
                    { email: { contains: searchQuery, mode: "insensitive" as const } },
                  ],
                },
              },
            },
          ],
        }
      : {}),
  };

  // Sequential pool-safe query 1: lightweight index of all matching real businesses
  const candidateBusinesses = await prisma.business.findMany({
    where: filteredBusinessWhere,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      currency: true,
      businessCategory: true,
      paymentGateway: true,
      paymentsEnabled: true,
      bankAccountNumber: true,
      paymentDetails: true,
      paystackSubaccountCode: true,
      createdAt: true,
      _count: {
        select: {
          users: true,
          leads: true,
          quotes: true,
          jobs: true,
          invoices: true,
        },
      },
    },
  });

  const candidateIds = candidateBusinesses.map((b) => b.id);

  // Sequential pool-safe query 2: lightweight invoice scalars for KPIs, currency & trend chart
  const scopedInvoices =
    candidateIds.length > 0
      ? await prisma.invoice.findMany({
          where: {
            businessId: { in: candidateIds },
            ...(createdRangeFilter ? { createdAt: createdRangeFilter } : {}),
          },
          select: {
            businessId: true,
            status: true,
            total: true,
            currency: true,
            createdAt: true,
            paidAt: true,
          },
        })
      : [];

  // Aggregate per-business revenue from the lightweight invoice scalars
  const invStatsByBiz = new Map<
    string,
    {
      paid: Array<{ total: number; currency: string }>;
      unpaid: Array<{ total: number; currency: string }>;
      paidCount: number;
      unpaidCount: number;
      paidUsdValue: number;
    }
  >();

  const platformPaidItems: Array<{ total: number; currency: string }> = [];
  const platformUnpaidItems: Array<{ total: number; currency: string }> = [];
  let platformPaidCount = 0;
  let platformUnpaidCount = 0;

  for (const inv of scopedInvoices) {
    let bucket = invStatsByBiz.get(inv.businessId);
    if (!bucket) {
      bucket = { paid: [], unpaid: [], paidCount: 0, unpaidCount: 0, paidUsdValue: 0 };
      invStatsByBiz.set(inv.businessId, bucket);
    }

    if (inv.status === "PAID") {
      bucket.paidCount += 1;
      bucket.paid.push({ total: inv.total, currency: inv.currency });
      platformPaidCount += 1;
      platformPaidItems.push({ total: inv.total, currency: inv.currency });
    } else if (inv.status === "DRAFT" || inv.status === "SENT" || inv.status === "OVERDUE") {
      bucket.unpaidCount += 1;
      bucket.unpaid.push({ total: inv.total, currency: inv.currency });
      platformUnpaidCount += 1;
      platformUnpaidItems.push({ total: inv.total, currency: inv.currency });
    }
  }

  for (const bucket of invStatsByBiz.values()) {
    if (bucket.paid.length > 0) {
      bucket.paidUsdValue = calculateMultiCurrencyTotals(bucket.paid, "USD").convertedTotal;
    }
  }

  // Apply PAID_ONLY filter cleanly using computed stats
  const effectiveBusinesses =
    paymentFilter === "PAID_ONLY"
      ? candidateBusinesses.filter((b) => (invStatsByBiz.get(b.id)?.paidCount ?? 0) > 0)
      : candidateBusinesses;

  const effectiveBizIds = effectiveBusinesses.map((b) => b.id);

  // Aggregate metrics across effective real businesses
  const categoryCountMap = new Map<string, number>();
  let totalUsersAcrossScope = 0;
  let onlineGatewayCount = 0;
  let paymentReadyCount = 0;
  let activeOperatingCount = 0;
  let newSignupsInWindow = 0;

  for (const biz of effectiveBusinesses) {
    totalUsersAcrossScope += biz._count.users;
    categoryCountMap.set(
      biz.businessCategory,
      (categoryCountMap.get(biz.businessCategory) ?? 0) + 1
    );
    const isOnline = biz.paymentsEnabled && biz.paymentGateway !== "MANUAL";
    if (isOnline) onlineGatewayCount += 1;
    const isReady = Boolean(
      isOnline ||
        biz.bankAccountNumber ||
        biz.paymentDetails ||
        biz.paystackSubaccountCode
    );
    if (isReady) paymentReadyCount += 1;
    if (biz._count.leads + biz._count.quotes + biz._count.jobs + biz._count.invoices > 0) {
      activeOperatingCount += 1;
    }

    const createdMs = biz.createdAt.getTime();
    const afterStart = !dateRange.startDate || createdMs >= dateRange.startDate.getTime();
    const beforeEnd = !dateRange.endDate || createdMs <= dateRange.endDate.getTime();
    if (afterStart && beforeEnd) {
      newSignupsInWindow += 1;
    }
  }

  const paidInNgn = calculateMultiCurrencyTotals(platformPaidItems, "NGN");
  const paidInUsd = calculateMultiCurrencyTotals(platformPaidItems, "USD");
  const unpaidInNgn = calculateMultiCurrencyTotals(platformUnpaidItems, "NGN");
  const unpaidInUsd = calculateMultiCurrencyTotals(platformUnpaidItems, "USD");

  // Funnel counts scoped to effective businesses & selected date window
  let funnelLeads = 0;
  let funnelQuotes = 0;
  let funnelJobs = 0;
  if (effectiveBizIds.length > 0) {
    funnelLeads = await prisma.lead.count({
      where: {
        businessId: { in: effectiveBizIds },
        ...(createdRangeFilter ? { createdAt: createdRangeFilter } : {}),
      },
    });
    funnelQuotes = await prisma.quote.count({
      where: {
        businessId: { in: effectiveBizIds },
        ...(createdRangeFilter ? { createdAt: createdRangeFilter } : {}),
      },
    });
    funnelJobs = await prisma.job.count({
      where: {
        businessId: { in: effectiveBizIds },
        ...(createdRangeFilter ? { createdAt: createdRangeFilter } : {}),
      },
    });
  }

  const effectiveIdSet = new Set(effectiveBizIds);
  const filteredInvoicesForChart = scopedInvoices.filter((inv) =>
    effectiveIdSet.has(inv.businessId)
  );

  const trendSeries = buildPlatformTrendSeries({
    businessDates: effectiveBusinesses
      .filter((b) => {
        const ms = b.createdAt.getTime();
        return (
          (!dateRange.startDate || ms >= dateRange.startDate.getTime()) &&
          (!dateRange.endDate || ms <= dateRange.endDate.getTime())
        );
      })
      .map((b) => b.createdAt),
    invoiceRows: filteredInvoicesForChart,
    dateRange,
    targetCurrency: "NGN",
  });

  // ─── Paginated Tab Queries (keeps payload tiny even at 1,000+ users) ─────────
  let paginatedBusinesses: AdminBusinessItem[] = [];
  let paginatedUsers: AdminUserRowItem[] = [];
  let paginatedActivities: AdminActivityItem[] = [];

  let totalTabItems = effectiveBusinesses.length;
  let pageSize: number = ADMIN_PAGE_SIZES.businesses;

  if (activeTab === "businesses") {
    pageSize = ADMIN_PAGE_SIZES.businesses;
    totalTabItems = effectiveBusinesses.length;
  } else if (activeTab === "users") {
    pageSize = ADMIN_PAGE_SIZES.users;
    totalTabItems =
      effectiveBizIds.length > 0
        ? await prisma.user.count({
            where: {
              businessId: { in: effectiveBizIds },
              ...(joinedOnly && createdRangeFilter ? { createdAt: createdRangeFilter } : {}),
              ...(searchQuery
                ? {
                    OR: [
                      { name: { contains: searchQuery, mode: "insensitive" as const } },
                      { email: { contains: searchQuery, mode: "insensitive" as const } },
                      { business: { name: { contains: searchQuery, mode: "insensitive" as const } } },
                      { business: { slug: { contains: searchQuery, mode: "insensitive" as const } } },
                    ],
                  }
                : {}),
            },
          })
        : 0;
  } else {
    pageSize = ADMIN_PAGE_SIZES.operations;
    const activityWhere = {
      businessId: { in: effectiveBizIds.length > 0 ? effectiveBizIds : ["__none__"] },
      notificationDismissed: false,
      ...(createdRangeFilter ? { occurredAt: createdRangeFilter } : {}),
      ...(opFilter === "PAID"
        ? { eventType: { contains: "paid", mode: "insensitive" as const } }
        : opFilter === "FAILURES"
        ? { status: "FAILURE" }
        : {}),
      ...(searchQuery
        ? {
            OR: [
              { eventType: { contains: searchQuery, mode: "insensitive" as const } },
              { detail: { contains: searchQuery, mode: "insensitive" as const } },
              { business: { name: { contains: searchQuery, mode: "insensitive" as const } } },
            ],
          }
        : {}),
    };
    totalTabItems =
      effectiveBizIds.length > 0 ? await prisma.activityLog.count({ where: activityWhere }) : 0;
  }

  const pagination = clampPage(sp.page, totalTabItems, pageSize);

  if (activeTab === "businesses" && effectiveBusinesses.length > 0) {
    const sorted = [...effectiveBusinesses].sort((a, b) => {
      if (sortMode === "HIGHEST_PAID") {
        const aVal = invStatsByBiz.get(a.id)?.paidUsdValue ?? 0;
        const bVal = invStatsByBiz.get(b.id)?.paidUsdValue ?? 0;
        return bVal - aVal || b.createdAt.getTime() - a.createdAt.getTime();
      }
      if (sortMode === "MOST_ACTIVITY") {
        const aOps = a._count.leads + a._count.quotes + a._count.jobs + a._count.invoices;
        const bOps = b._count.leads + b._count.quotes + b._count.jobs + b._count.invoices;
        return bOps - aOps || b.createdAt.getTime() - a.createdAt.getTime();
      }
      if (sortMode === "NAME_ASC") {
        return a.name.localeCompare(b.name);
      }
      return b.createdAt.getTime() - a.createdAt.getTime();
    });

    const pageSlice = sorted.slice(pagination.skip, pagination.skip + pagination.take);
    const pageIds = pageSlice.map((b) => b.id);

    const hydrated = await prisma.business.findMany({
      where: { id: { in: pageIds } },
      select: {
        id: true,
        name: true,
        slug: true,
        email: true,
        country: true,
        currency: true,
        businessCategory: true,
        workLabel: true,
        paymentGateway: true,
        paymentsEnabled: true,
        bankAccountNumber: true,
        paymentDetails: true,
        paystackSubaccountCode: true,
        createdAt: true,
        users: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            name: true,
            email: true,
            createdAt: true,
          },
        },
        _count: {
          select: {
            users: true,
            leads: true,
            quotes: true,
            jobs: true,
            invoices: true,
          },
        },
        activityLogs: {
          where: {
            notificationDismissed: false,
            ...(createdRangeFilter ? { occurredAt: createdRangeFilter } : {}),
          },
          orderBy: { occurredAt: "desc" },
          take: 5,
          select: {
            id: true,
            eventType: true,
            entityType: true,
            status: true,
            detail: true,
            occurredAt: true,
          },
        },
      },
    });

    const hydratedById = new Map(hydrated.map((h) => [h.id, h]));
    paginatedBusinesses = pageIds
      .map((id) => hydratedById.get(id))
      .filter((h): h is NonNullable<typeof h> => Boolean(h))
      .map((biz) => {
        const invBucket = invStatsByBiz.get(biz.id);
        const isPaymentReady = Boolean(
          (biz.paymentsEnabled && biz.paymentGateway !== "MANUAL") ||
            biz.bankAccountNumber ||
            biz.paymentDetails ||
            biz.paystackSubaccountCode
        );
        return {
          id: biz.id,
          name: biz.name,
          slug: biz.slug,
          email: biz.email,
          country: biz.country,
          currency: biz.currency,
          businessCategory: biz.businessCategory,
          workLabel: biz.workLabel,
          paymentGateway: biz.paymentGateway,
          paymentsEnabled: biz.paymentsEnabled,
          isPaymentReady,
          createdAt: biz.createdAt.toISOString(),
          users: biz.users.map((u) => ({
            id: u.id,
            name: u.name,
            email: u.email,
            createdAt: u.createdAt.toISOString(),
          })),
          counts: biz._count,
          paidInvoices: invBucket?.paid ?? [],
          unpaidInvoices: invBucket?.unpaid ?? [],
          paidCount: invBucket?.paidCount ?? 0,
          unpaidCount: invBucket?.unpaidCount ?? 0,
          recentOperations: biz.activityLogs.map((log) => ({
            id: log.id,
            eventType: log.eventType,
            entityType: log.entityType,
            status: log.status,
            detail: log.detail,
            occurredAt: log.occurredAt.toISOString(),
          })),
        };
      });
  } else if (activeTab === "users" && effectiveBizIds.length > 0) {
    const userRows = await prisma.user.findMany({
      where: {
        businessId: { in: effectiveBizIds },
        ...(joinedOnly && createdRangeFilter ? { createdAt: createdRangeFilter } : {}),
        ...(searchQuery
          ? {
              OR: [
                { name: { contains: searchQuery, mode: "insensitive" as const } },
                { email: { contains: searchQuery, mode: "insensitive" as const } },
                { business: { name: { contains: searchQuery, mode: "insensitive" as const } } },
                { business: { slug: { contains: searchQuery, mode: "insensitive" as const } } },
              ],
            }
          : {}),
      },
      orderBy:
        sortMode === "NAME_ASC"
          ? { name: "asc" }
          : { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.take,
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
        business: {
          select: {
            id: true,
            name: true,
            slug: true,
            currency: true,
            businessCategory: true,
            _count: {
              select: {
                leads: true,
                quotes: true,
                jobs: true,
                invoices: true,
              },
            },
          },
        },
      },
    });

    paginatedUsers = userRows.map((row) => {
      const invBucket = invStatsByBiz.get(row.business.id);
      const opsCount =
        row.business._count.leads +
        row.business._count.quotes +
        row.business._count.jobs +
        row.business._count.invoices;
      const paidTotals = calculateMultiCurrencyTotals(
        invBucket?.paid ?? [],
        row.business.currency
      );
      return {
        id: row.id,
        name: row.name,
        email: row.email,
        createdAt: row.createdAt.toISOString(),
        businessId: row.business.id,
        businessName: row.business.name,
        businessSlug: row.business.slug,
        businessCategory: row.business.businessCategory,
        currency: row.business.currency,
        opsCount,
        paidTotal: paidTotals.convertedTotal,
        paidCount: invBucket?.paidCount ?? 0,
      };
    });
  } else if (activeTab === "operations" && effectiveBizIds.length > 0) {
    const acts = await prisma.activityLog.findMany({
      where: {
        businessId: { in: effectiveBizIds },
        notificationDismissed: false,
        ...(createdRangeFilter ? { occurredAt: createdRangeFilter } : {}),
        ...(opFilter === "PAID"
          ? { eventType: { contains: "paid", mode: "insensitive" as const } }
          : opFilter === "FAILURES"
          ? { status: "FAILURE" }
          : {}),
        ...(searchQuery
          ? {
              OR: [
                { eventType: { contains: searchQuery, mode: "insensitive" as const } },
                { detail: { contains: searchQuery, mode: "insensitive" as const } },
                { business: { name: { contains: searchQuery, mode: "insensitive" as const } } },
              ],
            }
          : {}),
      },
      orderBy: { occurredAt: "desc" },
      skip: pagination.skip,
      take: pagination.take,
      select: {
        id: true,
        businessId: true,
        eventType: true,
        entityType: true,
        status: true,
        detail: true,
        occurredAt: true,
        business: {
          select: {
            name: true,
            slug: true,
            users: {
              take: 1,
              orderBy: { createdAt: "asc" },
              select: { name: true, email: true },
            },
          },
        },
      },
    });

    paginatedActivities = acts.map((act) => ({
      id: act.id,
      businessId: act.businessId,
      businessName: act.business.name,
      businessSlug: act.business.slug,
      ownerName:
        act.business.users[0]?.name?.trim() || act.business.users[0]?.email || "Owner",
      eventType: act.eventType,
      entityType: act.entityType,
      status: act.status,
      detail: act.detail,
      occurredAt: act.occurredAt.toISOString(),
    }));
  }

  const categorySummary = (["CUSTOM_ORDERS", "FREELANCE", "TRADES", "GENERAL"] as const).map(
    (category) => ({
      category,
      count: categoryCountMap.get(category) ?? 0,
    })
  );

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)]">
      {/* Standalone Top Bar */}
      <header className="border-b border-[var(--color-border)] bg-[var(--color-surface)] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <SettlevoLogo variant="full" size={28} />
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--color-primary-subtle)] text-[var(--color-success)] text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Owner Console</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle showLabel />
            <Link
              href={tenantSession ? "/dashboard" : "/login"}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] hover:bg-[var(--color-border)]/40 text-xs font-semibold text-[var(--color-text)] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">
                {tenantSession ? "Workspace" : "Business Login"}
              </span>
            </Link>
            {authorizedViaAdminLogin && <AdminLogoutButton />}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-5 sm:space-y-6">
        {/* Executive Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-4 sm:p-5 shadow-xs">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-text)]">
              Settlevo Platform Console
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-text-secondary)]">
              Real-time overview of registered businesses, user growth, revenue volume, and live operations.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 self-start sm:self-auto px-3 py-1.5 rounded-xl bg-[var(--color-surface-muted)] border border-[var(--color-border)] text-xs">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--color-success)] shrink-0" />
            <span className="font-mono font-medium text-[var(--color-text)] truncate max-w-[220px]">
              {signedInActor}
            </span>
          </div>
        </div>

        <AdminDashboardClient
          businesses={paginatedBusinesses}
          users={paginatedUsers}
          activities={paginatedActivities}
          metrics={{
            totalBusinesses: effectiveBusinesses.length,
            totalUsers: totalUsersAcrossScope,
            newSignupsInWindow,
            onlineGatewayCount,
            paymentReadyCount,
            activeOperatingCount,
            paidTotalNgn: paidInNgn.convertedTotal,
            paidTotalUsd: paidInUsd.convertedTotal,
            paidCurrencies: paidInUsd.currencies.map((code) => ({
              code,
              amount: paidInUsd.byCurrency[code] ?? 0,
            })),
            paidCount: platformPaidCount,
            unpaidTotalNgn: unpaidInNgn.convertedTotal,
            unpaidTotalUsd: unpaidInUsd.convertedTotal,
            unpaidCount: platformUnpaidCount,
            funnel: {
              leads: funnelLeads,
              quotes: funnelQuotes,
              jobs: funnelJobs,
              invoices: filteredInvoicesForChart.length,
              paidInvoices: platformPaidCount,
            },
            categories: categorySummary,
          }}
          trend={trendSeries}
          filters={{
            tab: activeTab,
            range: dateRange.key,
            rangeLabel: dateRange.label,
            from: dateRange.fromInput,
            to: dateRange.toInput,
            joinedOnly,
            q: searchQuery,
            category: categoryFilter,
            payment: paymentFilter,
            sort: sortMode,
            opFilter,
          }}
          pagination={{
            page: pagination.page,
            totalPages: pagination.totalPages,
            totalItems: totalTabItems,
            startItem: pagination.startItem,
            endItem: pagination.endItem,
          }}
        />
      </main>
    </div>
  );
}
