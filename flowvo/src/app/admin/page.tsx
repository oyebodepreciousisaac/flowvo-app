import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Prisma } from "@prisma/client";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getPlatformAdminSession, isPlatformAdminEmail } from "@/lib/platform-admin";
import {
  ADMIN_PAGE_SIZES,
  AUTOMATED_TEST_EMAIL_DOMAINS,
  buildPlatformTrendSeries,
  buildRealBusinessBaseWhere,
  clampPage,
  parseAdminDateRange,
  type AdminTrendPoint,
  type ParsedAdminDateRange,
} from "@/lib/admin-telemetry";
import { calculateMultiCurrencyTotals, convertCurrency } from "@/lib/currency";
import { parseBusinessBankDetails } from "@/lib/bank-details";
import { SettlevoLogo } from "@/components/brand/SettlevoLogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { AdminLogoutButton } from "./AdminLogoutButton";
import {
  AdminDashboardClient,
  type AdminActivityItem,
  type AdminBusinessItem,
  type AdminFeedbackItem,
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
  fbStatus?: string;
  fbCategory?: string;
  page?: string;
}

type FeedbackStatusFilter = "ALL" | "OPEN" | "REVIEWED" | "RESOLVED";
type FeedbackCategoryFilter = "ALL" | "BUG" | "FEATURE" | "UX" | "GENERAL" | "TESTIMONIAL";

function normalizeFeedbackStatus(raw?: string): FeedbackStatusFilter {
  if (raw === "OPEN" || raw === "REVIEWED" || raw === "RESOLVED") return raw;
  return "ALL";
}

function normalizeFeedbackCategory(raw?: string): FeedbackCategoryFilter {
  if (
    raw === "BUG" ||
    raw === "FEATURE" ||
    raw === "UX" ||
    raw === "GENERAL" ||
    raw === "TESTIMONIAL"
  ) {
    return raw;
  }
  return "ALL";
}

function normalizeTab(raw?: string): AdminTab {
  if (raw === "users" || raw === "operations" || raw === "feedback") return raw;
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

function buildSqlBusinessPredicate(params: {
  categoryFilter: string;
  paymentFilter: PaymentFilter;
  joinedOnly: boolean;
  dateRange: ParsedAdminDateRange;
  searchQuery: string;
}): Prisma.Sql {
  const conditions: Prisma.Sql[] = [
    Prisma.sql`EXISTS (SELECT 1 FROM "User" u WHERE u."businessId" = b."id")`,
  ];

  for (const domain of AUTOMATED_TEST_EMAIL_DOMAINS) {
    conditions.push(Prisma.sql`LOWER(b."email") NOT LIKE ${`%${domain}`}`);
  }

  if (params.categoryFilter !== "ALL") {
    conditions.push(Prisma.sql`b."businessCategory" = ${params.categoryFilter}`);
  }

  if (params.paymentFilter === "ONLINE_ONLY") {
    conditions.push(Prisma.sql`b."paymentsEnabled" = true AND b."paymentGateway" <> 'MANUAL'`);
  } else if (params.paymentFilter === "MANUAL_ONLY") {
    conditions.push(Prisma.sql`(b."paymentsEnabled" = false OR b."paymentGateway" = 'MANUAL')`);
  } else if (params.paymentFilter === "NEEDS_SETUP") {
    conditions.push(
      Prisma.sql`NOT ((b."paymentsEnabled" = true AND b."paymentGateway" <> 'MANUAL') OR b."bankAccountNumber" IS NOT NULL OR b."paystackSubaccountCode" IS NOT NULL OR (b."paymentDetails" IS NOT NULL AND b."paymentDetails" LIKE '%"accountNumber"%'))`
    );
  } else if (params.paymentFilter === "PAID_ONLY") {
    if (params.dateRange.startDate && params.dateRange.endDate) {
      conditions.push(
        Prisma.sql`EXISTS (SELECT 1 FROM "Invoice" ip WHERE ip."businessId" = b."id" AND ip."status" = 'PAID' AND ip."createdAt" >= ${params.dateRange.startDate} AND ip."createdAt" <= ${params.dateRange.endDate})`
      );
    } else {
      conditions.push(
        Prisma.sql`EXISTS (SELECT 1 FROM "Invoice" ip WHERE ip."businessId" = b."id" AND ip."status" = 'PAID')`
      );
    }
  }

  if (params.joinedOnly) {
    if (params.dateRange.startDate) {
      conditions.push(Prisma.sql`b."createdAt" >= ${params.dateRange.startDate}`);
    }
    if (params.dateRange.endDate) {
      conditions.push(Prisma.sql`b."createdAt" <= ${params.dateRange.endDate}`);
    }
  }

  if (params.searchQuery) {
    const likePattern = `%${params.searchQuery}%`;
    conditions.push(
      Prisma.sql`(
        b."name" ILIKE ${likePattern}
        OR b."email" ILIKE ${likePattern}
        OR b."slug" ILIKE ${likePattern}
        OR EXISTS (
          SELECT 1 FROM "User" us
          WHERE us."businessId" = b."id"
            AND (COALESCE(us."name", '') ILIKE ${likePattern} OR us."email" ILIKE ${likePattern})
        )
      )`
    );
  }

  return Prisma.join(conditions, " AND ");
}

async function queryDbTrendSeries(params: {
  sqlBusinessWhere: Prisma.Sql;
  dateRange: ParsedAdminDateRange;
}): Promise<AdminTrendPoint[]> {
  const { sqlBusinessWhere, dateRange } = params;
  const startBound = dateRange.startDate ?? new Date(Date.now() - 365 * 86_400_000);
  const endBound = dateRange.endDate ?? new Date();

  const truncGranularity =
    dateRange.bucketUnit === "hour3"
      ? "hour"
      : dateRange.bucketUnit === "day"
      ? "day"
      : dateRange.bucketUnit === "week"
      ? "week"
      : "month";

  const [signupBuckets, createdInvBuckets, paidInvBuckets] = await Promise.all([
    prisma.$queryRaw<Array<{ bucket: Date; cnt: bigint | number }>>`
      SELECT date_trunc(${truncGranularity}, b."createdAt" AT TIME ZONE 'UTC') AS "bucket",
             COUNT(*) AS "cnt"
      FROM "Business" b
      WHERE ${sqlBusinessWhere}
        AND b."createdAt" >= ${startBound}
        AND b."createdAt" <= ${endBound}
      GROUP BY 1
      ORDER BY 1 ASC
    `,
    prisma.$queryRaw<Array<{ bucket: Date; cnt: bigint | number }>>`
      SELECT date_trunc(${truncGranularity}, i."createdAt" AT TIME ZONE 'UTC') AS "bucket",
             COUNT(*) AS "cnt"
      FROM "Invoice" i
      INNER JOIN "Business" b ON b."id" = i."businessId"
      WHERE ${sqlBusinessWhere}
        AND i."createdAt" >= ${startBound}
        AND i."createdAt" <= ${endBound}
      GROUP BY 1
      ORDER BY 1 ASC
    `,
    prisma.$queryRaw<
      Array<{ bucket: Date; currency: string; totalSum: bigint | number; cnt: bigint | number }>
    >`
      SELECT date_trunc(${truncGranularity}, COALESCE(i."paidAt", i."createdAt") AT TIME ZONE 'UTC') AS "bucket",
             i."currency" AS "currency",
             COALESCE(SUM(i."total"), 0) AS "totalSum",
             COUNT(*) AS "cnt"
      FROM "Invoice" i
      INNER JOIN "Business" b ON b."id" = i."businessId"
      WHERE ${sqlBusinessWhere}
        AND i."status" = 'PAID'
        AND i."createdAt" >= ${startBound}
        AND i."createdAt" <= ${endBound}
      GROUP BY 1, 2
      ORDER BY 1 ASC
    `,
  ]);

  // Expand tiny DB aggregate counts into aligned zero-filled calendar/hourly series
  const baseSeries = buildPlatformTrendSeries({
    businessDates: [],
    invoiceRows: [],
    dateRange,
    targetCurrency: "NGN",
  });

  if (dateRange.bucketUnit === "hour3") {
    for (const row of signupBuckets) {
      const hr = new Date(row.bucket).getUTCHours();
      const idx = Math.min(7, Math.floor(hr / 3));
      if (baseSeries[idx]) baseSeries[idx].signupsCount += Number(row.cnt);
    }
    for (const row of createdInvBuckets) {
      const hr = new Date(row.bucket).getUTCHours();
      const idx = Math.min(7, Math.floor(hr / 3));
      if (baseSeries[idx]) baseSeries[idx].invoicesCreatedCount += Number(row.cnt);
    }
    for (const row of paidInvBuckets) {
      const hr = new Date(row.bucket).getUTCHours();
      const idx = Math.min(7, Math.floor(hr / 3));
      if (baseSeries[idx]) {
        baseSeries[idx].paidInvoicesCount += Number(row.cnt);
        baseSeries[idx].paidAmount += convertCurrency(Number(row.totalSum), row.currency, "NGN");
      }
    }
    return baseSeries;
  }

  const bucketKeyFor = (d: Date): string => {
    const utc = new Date(d);
    if (dateRange.bucketUnit === "month") {
      return `${utc.getUTCFullYear()}-${String(utc.getUTCMonth() + 1).padStart(2, "0")}`;
    }
    const ymd = `${utc.getUTCFullYear()}-${String(utc.getUTCMonth() + 1).padStart(2, "0")}-${String(
      utc.getUTCDate()
    ).padStart(2, "0")}`;
    return dateRange.bucketUnit === "week" ? `w-${ymd}` : ymd;
  };

  const seriesMap = new Map(baseSeries.map((pt) => [pt.key, pt]));

  const matchNearestBucket = (d: Date): AdminTrendPoint | undefined => {
    const exact = seriesMap.get(bucketKeyFor(d));
    if (exact) return exact;
    if (dateRange.bucketUnit === "week") {
      // Find bucket whose UTC week contains this truncated timestamp
      const ts = new Date(d).getTime();
      for (const pt of baseSeries) {
        const ptStart = new Date(`${pt.key.slice(2)}T00:00:00.000Z`).getTime();
        if (ts >= ptStart && ts < ptStart + 7 * 86_400_000) return pt;
      }
    }
    return undefined;
  };

  for (const row of signupBuckets) {
    const target = matchNearestBucket(row.bucket);
    if (target) target.signupsCount += Number(row.cnt);
  }
  for (const row of createdInvBuckets) {
    const target = matchNearestBucket(row.bucket);
    if (target) target.invoicesCreatedCount += Number(row.cnt);
  }
  for (const row of paidInvBuckets) {
    const target = matchNearestBucket(row.bucket);
    if (target) {
      target.paidInvoicesCount += Number(row.cnt);
      target.paidAmount += convertCurrency(Number(row.totalSum), row.currency, "NGN");
    }
  }

  return baseSeries;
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
  const fbStatus = normalizeFeedbackStatus(sp.fbStatus);
  const fbCategory = normalizeFeedbackCategory(sp.fbCategory);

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

  const effectiveBusinessWhere: Prisma.BusinessWhereInput = {
    ...baseRealWhere,
    ...(categoryFilter !== "ALL" ? { businessCategory: categoryFilter } : {}),
    ...(paymentFilter === "ONLINE_ONLY"
      ? { paymentsEnabled: true, paymentGateway: { not: "MANUAL" } }
      : paymentFilter === "MANUAL_ONLY"
      ? { OR: [{ paymentsEnabled: false }, { paymentGateway: "MANUAL" }] }
      : paymentFilter === "NEEDS_SETUP"
      ? {
          AND: [
            { OR: [{ paymentsEnabled: false }, { paymentGateway: "MANUAL" }] },
            { bankAccountNumber: null },
            { paystackSubaccountCode: null },
            {
              OR: [
                { paymentDetails: null },
                { NOT: { paymentDetails: { contains: "accountNumber" } } },
              ],
            },
          ],
        }
      : paymentFilter === "PAID_ONLY"
      ? {
          invoices: {
            some: {
              status: "PAID",
              ...(createdRangeFilter ? { createdAt: createdRangeFilter } : {}),
            },
          },
        }
      : {}),
    ...(joinedOnly && createdRangeFilter ? { createdAt: createdRangeFilter } : {}),
    ...(searchQuery
      ? {
          OR: [
            { name: { contains: searchQuery, mode: "insensitive" } },
            { email: { contains: searchQuery, mode: "insensitive" } },
            { phone: { contains: searchQuery, mode: "insensitive" } },
            { slug: { contains: searchQuery, mode: "insensitive" } },
            {
              users: {
                some: {
                  OR: [
                    { name: { contains: searchQuery, mode: "insensitive" } },
                    { email: { contains: searchQuery, mode: "insensitive" } },
                  ],
                },
              },
            },
          ],
        }
      : {}),
  };

  // DB-level scalar aggregations (no full-table findMany or 10k-element IN arrays)
  const totalBusinesses = await prisma.business.count({ where: effectiveBusinessWhere });
  const newSignupsInWindow = createdRangeFilter
    ? await prisma.business.count({
        where: { ...effectiveBusinessWhere, createdAt: createdRangeFilter },
      })
    : totalBusinesses;
  const totalUsersAcrossScope = await prisma.user.count({
    where: { business: effectiveBusinessWhere },
  });
  const onlineGatewayCount = await prisma.business.count({
    where: {
      ...effectiveBusinessWhere,
      paymentsEnabled: true,
      paymentGateway: { not: "MANUAL" },
    },
  });
  const paymentReadyCount = await prisma.business.count({
    where: {
      ...effectiveBusinessWhere,
      OR: [
        { paymentsEnabled: true, paymentGateway: { not: "MANUAL" } },
        { bankAccountNumber: { not: null } },
        { paymentDetails: { contains: "accountNumber" } },
        { paystackSubaccountCode: { not: null } },
      ],
    },
  });
  const activeOperatingCount = await prisma.business.count({
    where: {
      ...effectiveBusinessWhere,
      OR: [
        { leads: { some: {} } },
        { quotes: { some: {} } },
        { jobs: { some: {} } },
        { invoices: { some: {} } },
      ],
    },
  });

  const categoryGroups = await prisma.business.groupBy({
    by: ["businessCategory"],
    where: effectiveBusinessWhere,
    _count: { _all: true },
  });
  const categoryCountMap = new Map(
    categoryGroups.map((g) => [g.businessCategory, g._count._all])
  );

  // Business-level activation funnel & acquisition channel counts ($0 DB analytics)
  const [
    bizWithRequestCount,
    bizWithQuoteCount,
    bizWithJobCount,
    bizWithPaidCount,
    acquisitionGroups,
    totalFeedbackCount,
    openFeedbackCount,
  ] = await Promise.all([
    prisma.business.count({ where: { ...effectiveBusinessWhere, leads: { some: {} } } }),
    prisma.business.count({ where: { ...effectiveBusinessWhere, quotes: { some: {} } } }),
    prisma.business.count({ where: { ...effectiveBusinessWhere, jobs: { some: {} } } }),
    prisma.business.count({
      where: { ...effectiveBusinessWhere, invoices: { some: { status: "PAID" } } },
    }),
    prisma.business.groupBy({
      by: ["acquisitionSource"],
      where: effectiveBusinessWhere,
      _count: { _all: true },
    }),
    prisma.feedback.count({ where: { business: baseRealWhere } }),
    prisma.feedback.count({ where: { business: baseRealWhere, status: "OPEN" } }),
  ]);

  const acquisitionSources = acquisitionGroups
    .map((g) => ({
      source: g.acquisitionSource || "Unspecified",
      count: g._count._all,
    }))
    .sort((a, b) => b.count - a.count);

  // Invoice totals & currency mix aggregated inside PostgreSQL (~4-16 rows total)
  const invoiceTotalsRaw = await prisma.invoice.groupBy({
    by: ["status", "currency"],
    where: {
      business: effectiveBusinessWhere,
      ...(createdRangeFilter ? { createdAt: createdRangeFilter } : {}),
    },
    _sum: { total: true },
    _count: { _all: true },
  });

  const platformPaidItems: Array<{ total: number; currency: string }> = [];
  const platformUnpaidItems: Array<{ total: number; currency: string }> = [];
  let platformPaidCount = 0;
  let platformUnpaidCount = 0;
  let totalInvoicesInWindow = 0;

  for (const row of invoiceTotalsRaw) {
    const sum = row._sum.total ?? 0;
    const count = row._count._all;
    totalInvoicesInWindow += count;
    if (row.status === "PAID") {
      platformPaidCount += count;
      platformPaidItems.push({ total: sum, currency: row.currency });
    } else if (row.status === "DRAFT" || row.status === "SENT" || row.status === "OVERDUE") {
      platformUnpaidCount += count;
      platformUnpaidItems.push({ total: sum, currency: row.currency });
    }
  }

  const paidInNgn = calculateMultiCurrencyTotals(platformPaidItems, "NGN");
  const paidInUsd = calculateMultiCurrencyTotals(platformPaidItems, "USD");
  const unpaidInNgn = calculateMultiCurrencyTotals(platformUnpaidItems, "NGN");
  const unpaidInUsd = calculateMultiCurrencyTotals(platformUnpaidItems, "USD");

  const funnelLeads = await prisma.lead.count({
    where: {
      business: effectiveBusinessWhere,
      ...(createdRangeFilter ? { createdAt: createdRangeFilter } : {}),
    },
  });
  const funnelQuotes = await prisma.quote.count({
    where: {
      business: effectiveBusinessWhere,
      ...(createdRangeFilter ? { createdAt: createdRangeFilter } : {}),
    },
  });
  const funnelJobs = await prisma.job.count({
    where: {
      business: effectiveBusinessWhere,
      ...(createdRangeFilter ? { createdAt: createdRangeFilter } : {}),
    },
  });

  const sqlBusinessWhere = buildSqlBusinessPredicate({
    categoryFilter,
    paymentFilter,
    joinedOnly,
    dateRange,
    searchQuery,
  });

  const trendSeries = await queryDbTrendSeries({
    sqlBusinessWhere,
    dateRange,
  });

  // ─── Strictly Paginated Active Tab Queries (<= 25 rows loaded into Node) ────
  let paginatedBusinesses: AdminBusinessItem[] = [];
  let paginatedUsers: AdminUserRowItem[] = [];
  let paginatedActivities: AdminActivityItem[] = [];
  let paginatedFeedback: AdminFeedbackItem[] = [];

  let totalTabItems = totalBusinesses;
  let pageSize: number = ADMIN_PAGE_SIZES.businesses;

  const userTabWhere: Prisma.UserWhereInput = {
    business: effectiveBusinessWhere,
    ...(joinedOnly && createdRangeFilter ? { createdAt: createdRangeFilter } : {}),
    ...(searchQuery
      ? {
          OR: [
            { name: { contains: searchQuery, mode: "insensitive" } },
            { email: { contains: searchQuery, mode: "insensitive" } },
            { business: { name: { contains: searchQuery, mode: "insensitive" } } },
            { business: { slug: { contains: searchQuery, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const activityTabWhere: Prisma.ActivityLogWhereInput = {
    business: effectiveBusinessWhere,
    notificationDismissed: false,
    ...(createdRangeFilter ? { occurredAt: createdRangeFilter } : {}),
    ...(opFilter === "PAID"
      ? { eventType: { contains: "paid", mode: "insensitive" } }
      : opFilter === "FAILURES"
      ? { status: "FAILURE" }
      : {}),
    ...(searchQuery
      ? {
          OR: [
            { eventType: { contains: searchQuery, mode: "insensitive" } },
            { detail: { contains: searchQuery, mode: "insensitive" } },
            { business: { name: { contains: searchQuery, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const feedbackTabWhere = {
    business: baseRealWhere,
    ...(createdRangeFilter ? { createdAt: createdRangeFilter } : {}),
    ...(fbStatus !== "ALL" ? { status: fbStatus } : {}),
    ...(fbCategory !== "ALL" ? { category: fbCategory } : {}),
    ...(searchQuery
      ? {
          OR: [
            { title: { contains: searchQuery, mode: "insensitive" as const } },
            { message: { contains: searchQuery, mode: "insensitive" as const } },
            { adminNotes: { contains: searchQuery, mode: "insensitive" as const } },
            { business: { name: { contains: searchQuery, mode: "insensitive" as const } } },
          ],
        }
      : {}),
  };

  if (activeTab === "users") {
    pageSize = ADMIN_PAGE_SIZES.users;
    totalTabItems = await prisma.user.count({ where: userTabWhere });
  } else if (activeTab === "operations") {
    pageSize = ADMIN_PAGE_SIZES.operations;
    totalTabItems = await prisma.activityLog.count({ where: activityTabWhere });
  } else if (activeTab === "feedback") {
    pageSize = ADMIN_PAGE_SIZES.feedback;
    totalTabItems = await prisma.feedback.count({ where: feedbackTabWhere });
  }

  const pagination = clampPage(sp.page, totalTabItems, pageSize);

  const bizSelect = {
    id: true,
    name: true,
    slug: true,
    email: true,
    phone: true,
    notificationPhone: true,
    country: true,
    currency: true,
    businessCategory: true,
    workLabel: true,
    paymentGateway: true,
    paymentsEnabled: true,
    bankName: true,
    bankAccountNumber: true,
    bankAccountName: true,
    paymentDetails: true,
    paystackSubaccountCode: true,
    acquisitionSource: true,
    onboardingStepSent: true,
    lastOnboardingEmailAt: true,
    adminNotes: true,
    createdAt: true,
    users: {
      orderBy: { createdAt: "asc" as const },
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
      orderBy: { occurredAt: "desc" as const },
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
  } as const;

  if (activeTab === "businesses" && totalBusinesses > 0) {
    let hydratedRows;

    if (sortMode === "HIGHEST_PAID") {
      // Ordered directly in PostgreSQL without pulling full business list
      const orderedIdsResult = await prisma.$queryRaw<Array<{ id: string }>>`
        SELECT b."id"
        FROM "Business" b
        LEFT JOIN "Invoice" i
          ON i."businessId" = b."id"
         AND i."status" = 'PAID'
        WHERE ${sqlBusinessWhere}
        GROUP BY b."id", b."createdAt"
        ORDER BY COALESCE(SUM(i."total"), 0) DESC, b."createdAt" DESC
        LIMIT ${pagination.take}
        OFFSET ${pagination.skip}
      `;
      const orderedIds = orderedIdsResult.map((r) => r.id);
      const rawFetched =
        orderedIds.length > 0
          ? await prisma.business.findMany({
              where: { id: { in: orderedIds } },
              select: bizSelect,
            })
          : [];
      const byId = new Map(rawFetched.map((r) => [r.id, r]));
      hydratedRows = orderedIds
        .map((id) => byId.get(id))
        .filter((r): r is NonNullable<typeof r> => Boolean(r));
    } else {
      hydratedRows = await prisma.business.findMany({
        where: effectiveBusinessWhere,
        orderBy:
          sortMode === "NAME_ASC"
            ? { name: "asc" }
            : sortMode === "MOST_ACTIVITY"
            ? { invoices: { _count: "desc" } }
            : { createdAt: "desc" },
        skip: pagination.skip,
        take: pagination.take,
        select: bizSelect,
      });
    }

    const pageBizIds = hydratedRows.map((b) => b.id);
    const pageInvGroups =
      pageBizIds.length > 0
        ? await prisma.invoice.groupBy({
            by: ["businessId", "status", "currency"],
            where: {
              businessId: { in: pageBizIds },
              ...(createdRangeFilter ? { createdAt: createdRangeFilter } : {}),
            },
            _sum: { total: true },
            _count: { _all: true },
          })
        : [];

    const pageInvMap = new Map<
      string,
      {
        paid: Array<{ total: number; currency: string }>;
        unpaid: Array<{ total: number; currency: string }>;
        paidCount: number;
        unpaidCount: number;
      }
    >();

    for (const row of pageInvGroups) {
      let bucket = pageInvMap.get(row.businessId);
      if (!bucket) {
        bucket = { paid: [], unpaid: [], paidCount: 0, unpaidCount: 0 };
        pageInvMap.set(row.businessId, bucket);
      }
      const sum = row._sum.total ?? 0;
      const cnt = row._count._all;
      if (row.status === "PAID") {
        bucket.paidCount += cnt;
        bucket.paid.push({ total: sum, currency: row.currency });
      } else if (row.status === "DRAFT" || row.status === "SENT" || row.status === "OVERDUE") {
        bucket.unpaidCount += cnt;
        bucket.unpaid.push({ total: sum, currency: row.currency });
      }
    }

    paginatedBusinesses = hydratedRows.map((biz) => {
      const invBucket = pageInvMap.get(biz.id);
      const parsedBank = parseBusinessBankDetails(biz);
      const isPaymentReady = Boolean(
        (biz.paymentsEnabled && biz.paymentGateway !== "MANUAL") ||
          parsedBank.accountNumber ||
          biz.paystackSubaccountCode
      );
      return {
        id: biz.id,
        name: biz.name,
        slug: biz.slug,
        email: biz.email,
        phone: biz.phone || biz.notificationPhone || null,
        country: biz.country,
        currency: biz.currency,
        businessCategory: biz.businessCategory,
        workLabel: biz.workLabel,
        paymentGateway: biz.paymentGateway,
        paymentsEnabled: biz.paymentsEnabled,
        isPaymentReady,
        acquisitionSource: biz.acquisitionSource,
        onboardingStepSent: biz.onboardingStepSent,
        lastOnboardingEmailAt: biz.lastOnboardingEmailAt
          ? biz.lastOnboardingEmailAt.toISOString()
          : null,
        adminNotes: biz.adminNotes,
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
  } else if (activeTab === "users" && totalTabItems > 0) {
    const userRows = await prisma.user.findMany({
      where: userTabWhere,
      orderBy: sortMode === "NAME_ASC" ? { name: "asc" } : { createdAt: "desc" },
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

    const userBizIds = Array.from(new Set(userRows.map((r) => r.business.id)));
    const userInvGroups =
      userBizIds.length > 0
        ? await prisma.invoice.groupBy({
            by: ["businessId", "currency"],
            where: {
              businessId: { in: userBizIds },
              status: "PAID",
              ...(createdRangeFilter ? { createdAt: createdRangeFilter } : {}),
            },
            _sum: { total: true },
            _count: { _all: true },
          })
        : [];

    const userPaidMap = new Map<
      string,
      { items: Array<{ total: number; currency: string }>; count: number }
    >();
    for (const row of userInvGroups) {
      const bucket = userPaidMap.get(row.businessId) ?? { items: [], count: 0 };
      bucket.count += row._count._all;
      bucket.items.push({ total: row._sum.total ?? 0, currency: row.currency });
      userPaidMap.set(row.businessId, bucket);
    }

    paginatedUsers = userRows.map((row) => {
      const bucket = userPaidMap.get(row.business.id);
      const opsCount =
        row.business._count.leads +
        row.business._count.quotes +
        row.business._count.jobs +
        row.business._count.invoices;
      const paidTotals = calculateMultiCurrencyTotals(
        bucket?.items ?? [],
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
        paidCount: bucket?.count ?? 0,
      };
    });
  } else if (activeTab === "operations" && totalTabItems > 0) {
    const acts = await prisma.activityLog.findMany({
      where: activityTabWhere,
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
  } else if (activeTab === "feedback" && totalTabItems > 0) {
    const feedbackRows = await prisma.feedback.findMany({
      where: feedbackTabWhere,
      orderBy: { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.take,
      select: {
        id: true,
        category: true,
        title: true,
        message: true,
        triggerSource: true,
        pagePath: true,
        deviceInfo: true,
        status: true,
        adminNotes: true,
        resolvedAt: true,
        createdAt: true,
        business: { select: { name: true, slug: true } },
        user: { select: { name: true, email: true } },
      },
    });

    paginatedFeedback = feedbackRows.map((fb) => ({
      id: fb.id,
      category: fb.category,
      title: fb.title,
      message: fb.message,
      triggerSource: fb.triggerSource,
      pagePath: fb.pagePath,
      deviceInfo: fb.deviceInfo,
      status: fb.status,
      adminNotes: fb.adminNotes,
      resolvedAt: fb.resolvedAt ? fb.resolvedAt.toISOString() : null,
      createdAt: fb.createdAt.toISOString(),
      businessName: fb.business.name,
      businessSlug: fb.business.slug,
      userEmail: fb.user.email,
      userName: fb.user.name,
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
              DB-aggregated telemetry across 10,000+ scalable workspaces, user directory, revenue volume, and live operations.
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
          feedbackItems={paginatedFeedback}
          metrics={{
            totalBusinesses,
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
              invoices: totalInvoicesInWindow,
              paidInvoices: platformPaidCount,
            },
            activation: {
              registered: totalBusinesses,
              withRequest: bizWithRequestCount,
              withQuote: bizWithQuoteCount,
              withJob: bizWithJobCount,
              withPaid: bizWithPaidCount,
            },
            acquisitionSources,
            totalFeedbackCount,
            openFeedbackCount,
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
            fbStatus,
            fbCategory,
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
