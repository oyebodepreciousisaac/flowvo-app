import { convertCurrency } from "@/lib/currency";

export type AdminDateRangeKey = "all" | "today" | "7d" | "30d" | "90d" | "custom";
export type AdminBucketUnit = "hour3" | "day" | "week" | "month";

export interface ParsedAdminDateRange {
  key: AdminDateRangeKey;
  label: string;
  startDate: Date | null;
  endDate: Date | null;
  fromInput: string;
  toInput: string;
  bucketUnit: AdminBucketUnit;
}

export interface AdminTrendPoint {
  key: string;
  label: string;
  paidAmount: number;
  signupsCount: number;
  invoicesCreatedCount: number;
  paidInvoicesCount: number;
}

export const ADMIN_PAGE_SIZES = {
  businesses: 15,
  users: 20,
  operations: 25,
  feedback: 25,
} as const;

export const AUTOMATED_TEST_EMAIL_DOMAINS = [
  "@example.com",
  "@flowvo.test",
  "@test.com",
] as const;

export function isAutomatedTestEmail(email?: string | null): boolean {
  if (!email) return false;
  const lower = email.trim().toLowerCase();
  return AUTOMATED_TEST_EMAIL_DOMAINS.some((suffix) => lower.endsWith(suffix));
}

/**
 * Shared Prisma Business filter enforcing real registered workspaces:
 * must have >= 1 User and not belong to automated test email domains.
 */
export function buildRealBusinessBaseWhere() {
  return {
    users: { some: {} },
    NOT: AUTOMATED_TEST_EMAIL_DOMAINS.map((suffix) => ({
      email: { endsWith: suffix, mode: "insensitive" as const },
    })),
  };
}

function toYmd(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseIsoDayStart(raw?: string | null): Date | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) return null;
  const parsed = new Date(`${raw.trim()}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function parseIsoDayEnd(raw?: string | null): Date | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) return null;
  const parsed = new Date(`${raw.trim()}T23:59:59.999Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function parseAdminDateRange(params: {
  range?: string | null;
  from?: string | null;
  to?: string | null;
  now?: Date;
}): ParsedAdminDateRange {
  const now = params.now ?? new Date();
  const todayStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0)
  );
  const todayEnd = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999)
  );

  const rawKey = (params.range || "all").toLowerCase();

  if (rawKey === "today") {
    return {
      key: "today",
      label: "Today",
      startDate: todayStart,
      endDate: todayEnd,
      fromInput: toYmd(todayStart),
      toInput: toYmd(todayEnd),
      bucketUnit: "hour3",
    };
  }

  if (rawKey === "7d") {
    const start = new Date(todayStart.getTime() - 6 * 86_400_000);
    return {
      key: "7d",
      label: "Last 7 Days",
      startDate: start,
      endDate: todayEnd,
      fromInput: toYmd(start),
      toInput: toYmd(todayEnd),
      bucketUnit: "day",
    };
  }

  if (rawKey === "30d") {
    const start = new Date(todayStart.getTime() - 29 * 86_400_000);
    return {
      key: "30d",
      label: "Last 30 Days",
      startDate: start,
      endDate: todayEnd,
      fromInput: toYmd(start),
      toInput: toYmd(todayEnd),
      bucketUnit: "day",
    };
  }

  if (rawKey === "90d") {
    const start = new Date(todayStart.getTime() - 89 * 86_400_000);
    return {
      key: "90d",
      label: "Last 90 Days",
      startDate: start,
      endDate: todayEnd,
      fromInput: toYmd(start),
      toInput: toYmd(todayEnd),
      bucketUnit: "week",
    };
  }

  if (rawKey === "custom") {
    let start = parseIsoDayStart(params.from);
    let end = parseIsoDayEnd(params.to);
    if (start && end && start.getTime() > end.getTime()) {
      const swapFrom = toYmd(end);
      const swapTo = toYmd(start);
      start = parseIsoDayStart(swapFrom);
      end = parseIsoDayEnd(swapTo);
    }
    if (start || end) {
      const effectiveStart = start ?? new Date(todayStart.getTime() - 29 * 86_400_000);
      const effectiveEnd = end ?? todayEnd;
      const spanDays = Math.max(
        1,
        Math.ceil((effectiveEnd.getTime() - effectiveStart.getTime()) / 86_400_000)
      );
      const bucketUnit: AdminBucketUnit =
        spanDays <= 2 ? "hour3" : spanDays <= 35 ? "day" : spanDays <= 180 ? "week" : "month";
      return {
        key: "custom",
        label: `${toYmd(effectiveStart)} → ${toYmd(effectiveEnd)}`,
        startDate: start,
        endDate: end,
        fromInput: start ? toYmd(start) : "",
        toInput: end ? toYmd(end) : "",
        bucketUnit,
      };
    }
  }

  return {
    key: "all",
    label: "All Time",
    startDate: null,
    endDate: null,
    fromInput: "",
    toInput: "",
    bucketUnit: "month",
  };
}

export function buildPlatformTrendSeries(params: {
  businessDates: Date[];
  invoiceRows: Array<{
    status: string;
    total: number;
    currency: string;
    createdAt: Date;
    paidAt: Date | null;
  }>;
  dateRange: ParsedAdminDateRange;
  targetCurrency: string;
  now?: Date;
}): AdminTrendPoint[] {
  const now = params.now ?? new Date();
  const { dateRange, targetCurrency } = params;

  const buckets: Array<{
    key: string;
    label: string;
    startMs: number;
    endMs: number;
  }> = [];

  if (dateRange.bucketUnit === "hour3" && dateRange.startDate) {
    const baseMs = dateRange.startDate.getTime();
    for (let i = 0; i < 8; i++) {
      const startMs = baseMs + i * 3 * 3_600_000;
      const endMs = startMs + 3 * 3_600_000 - 1;
      const hourLabel = `${String(i * 3).padStart(2, "0")}:00`;
      buckets.push({ key: `h-${i}`, label: hourLabel, startMs, endMs });
    }
  } else if (dateRange.bucketUnit === "day") {
    const end = dateRange.endDate ?? now;
    const start =
      dateRange.startDate ??
      new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate() - 29, 0, 0, 0));
    const cursor = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())
    );
    const endDayMs = Date.UTC(
      end.getUTCFullYear(),
      end.getUTCMonth(),
      end.getUTCDate(),
      23,
      59,
      59,
      999
    );
    const fmt = new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
    while (cursor.getTime() <= endDayMs && buckets.length < 40) {
      const startMs = cursor.getTime();
      const endMs = startMs + 86_400_000 - 1;
      buckets.push({
        key: toYmd(cursor),
        label: fmt.format(cursor),
        startMs,
        endMs,
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  } else if (dateRange.bucketUnit === "week") {
    const end = dateRange.endDate ?? now;
    const start = dateRange.startDate ?? new Date(end.getTime() - 89 * 86_400_000);
    const cursor = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())
    );
    const endMsLimit = end.getTime();
    const fmt = new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
    while (cursor.getTime() <= endMsLimit && buckets.length < 28) {
      const startMs = cursor.getTime();
      const endMs = Math.min(endMsLimit, startMs + 7 * 86_400_000 - 1);
      buckets.push({
        key: `w-${toYmd(cursor)}`,
        label: fmt.format(cursor),
        startMs,
        endMs,
      });
      cursor.setUTCDate(cursor.getUTCDate() + 7);
    }
  } else {
    const endRef = dateRange.endDate ?? now;
    const endMonth = new Date(Date.UTC(endRef.getUTCFullYear(), endRef.getUTCMonth(), 1));
    let earliestTs = endMonth.getTime();
    for (const d of params.businessDates) {
      if (d.getTime() < earliestTs) earliestTs = d.getTime();
    }
    const earliestDate = dateRange.startDate ?? new Date(earliestTs);
    let cursor = new Date(
      Date.UTC(earliestDate.getUTCFullYear(), earliestDate.getUTCMonth(), 1)
    );
    const maxStart = new Date(
      Date.UTC(endMonth.getUTCFullYear(), endMonth.getUTCMonth() - 11, 1)
    );
    if (cursor.getTime() < maxStart.getTime()) {
      cursor = maxStart;
    }
    const min4Start = new Date(
      Date.UTC(endMonth.getUTCFullYear(), endMonth.getUTCMonth() - 3, 1)
    );
    if (!dateRange.startDate && cursor.getTime() > min4Start.getTime()) {
      cursor = min4Start;
    }

    const fmt = new Intl.DateTimeFormat("en-GB", {
      month: "short",
      year: "2-digit",
      timeZone: "UTC",
    });
    while (cursor.getTime() <= endMonth.getTime() && buckets.length < 12) {
      const y = cursor.getUTCFullYear();
      const m = cursor.getUTCMonth();
      const startMs = Date.UTC(y, m, 1, 0, 0, 0, 0);
      const endMs = Date.UTC(y, m + 1, 0, 23, 59, 59, 999);
      buckets.push({
        key: `${y}-${String(m + 1).padStart(2, "0")}`,
        label: fmt.format(cursor),
        startMs,
        endMs,
      });
      cursor = new Date(Date.UTC(y, m + 1, 1));
    }
  }

  const series: AdminTrendPoint[] = buckets.map((b) => ({
    key: b.key,
    label: b.label,
    paidAmount: 0,
    signupsCount: 0,
    invoicesCreatedCount: 0,
    paidInvoicesCount: 0,
  }));

  for (const bizDate of params.businessDates) {
    const ms = bizDate.getTime();
    for (let i = 0; i < buckets.length; i++) {
      if (ms >= buckets[i].startMs && ms <= buckets[i].endMs) {
        series[i].signupsCount += 1;
        break;
      }
    }
  }

  for (const inv of params.invoiceRows) {
    const createdMs = inv.createdAt.getTime();
    for (let i = 0; i < buckets.length; i++) {
      if (createdMs >= buckets[i].startMs && createdMs <= buckets[i].endMs) {
        series[i].invoicesCreatedCount += 1;
        break;
      }
    }

    if (inv.status === "PAID") {
      const paidMs = (inv.paidAt ?? inv.createdAt).getTime();
      for (let i = 0; i < buckets.length; i++) {
        if (paidMs >= buckets[i].startMs && paidMs <= buckets[i].endMs) {
          series[i].paidInvoicesCount += 1;
          series[i].paidAmount += convertCurrency(inv.total, inv.currency, targetCurrency);
          break;
        }
      }
    }
  }

  return series;
}

export function clampPage(
  rawPage: string | number | null | undefined,
  totalItems: number,
  pageSize: number
) {
  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const parsed =
    typeof rawPage === "number" ? rawPage : parseInt(String(rawPage ?? "1"), 10);
  const page = Number.isFinite(parsed) ? Math.min(totalPages, Math.max(1, parsed)) : 1;
  const skip = (page - 1) * safeSize;
  const startItem = totalItems === 0 ? 0 : skip + 1;
  const endItem = Math.min(totalItems, skip + safeSize);

  return {
    page,
    pageSize: safeSize,
    totalPages,
    skip,
    take: safeSize,
    startItem,
    endItem,
  };
}
