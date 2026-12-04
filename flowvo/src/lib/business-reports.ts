import { convertCurrency, formatAmount } from "@/lib/currency";

export type ReportPeriod = "weekly" | "monthly" | "quarterly" | "yearly" | "custom";

export interface ReportSeriesPoint {
  label: string;
  paidAmount: number; // in smallest unit of targetCurrency
  quotedAmount: number; // in smallest unit of targetCurrency
  paidFormatted: string;
  quotedFormatted: string;
  invoiceCount: number;
}

export interface TopServiceRow {
  name: string;
  count: number;
  revenueAmount: number;
  revenueFormatted: string;
}

export interface TopCustomerRow {
  name: string;
  email: string;
  paidCount: number;
  revenueAmount: number;
  revenueFormatted: string;
}

export interface ReportCsvRow {
  invoiceNumber: string;
  customerName: string;
  paymentPhase: string;
  status: string;
  currency: string;
  amountFormatted: string;
  dateIso: string;
}

export interface BusinessReportData {
  period: ReportPeriod;
  currency: string;
  currentPeriodLabel: string;
  previousPeriodLabel: string;
  currentCollected: number;
  previousCollected: number;
  collectedChangePct: number | null;
  allTimeCollected: number;
  collectionRatePct: number;
  averageSaleAmount: number;
  paidInvoiceCount: number;
  uniqueCustomerCount: number;
  repeatCustomerCount: number;
  waitingAmount: number;
  waitingCount: number;
  overdueAmount: number;
  overdueCount: number;
  currentRequestsCount: number;
  previousRequestsCount: number;
  quotesSentCount: number;
  quotesAcceptedCount: number;
  quoteAcceptanceRate: number;
  completedWorkCount: number;
  onlinePaidAmount: number;
  onlinePaidCount: number;
  manualPaidAmount: number;
  manualPaidCount: number;
  series: ReportSeriesPoint[];
  topServices: TopServiceRow[];
  topCustomers: TopCustomerRow[];
  csvRows: ReportCsvRow[];
}

export interface ReportInputLead {
  id: string;
  serviceType: string;
  createdAt: Date | string;
}

export interface ReportInputQuote {
  id: string;
  total: number;
  currency: string;
  status: string;
  sentAt: Date | string | null;
  acceptedAt: Date | string | null;
  createdAt: Date | string;
}

export interface ReportInputJob {
  id: string;
  status: string;
  completedAt: Date | string | null;
  createdAt: Date | string;
}

export interface ReportInputInvoice {
  id: string;
  invoiceNumber: string;
  customerName: string;
  customerEmail?: string | null;
  lineItems: string;
  total: number;
  currency: string;
  paymentPhase: string;
  status: string;
  paymentReference: string | null;
  gatewayPaymentId: string | null;
  paidAt: Date | string | null;
  createdAt: Date | string;
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function getInvoiceEffectiveDate(inv: ReportInputInvoice): Date {
  return toDate(inv.paidAt || inv.createdAt);
}

function formatShortDayMonth(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(date);
}

function formatShortMonth(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", { month: "short", year: "2-digit" }).format(date);
}

function formatQuarterLabel(date: Date): string {
  const q = Math.floor(date.getMonth() / 3) + 1;
  const yy = String(date.getFullYear()).slice(-2);
  return `Q${q} '${yy}`;
}

export function buildBusinessReport({
  period,
  targetCurrency,
  now = new Date(),
  customStart,
  customEnd,
  leads,
  quotes,
  jobs,
  invoices,
}: {
  period: ReportPeriod;
  targetCurrency: string;
  now?: Date;
  customStart?: Date | string;
  customEnd?: Date | string;
  leads: ReportInputLead[];
  quotes: ReportInputQuote[];
  jobs: ReportInputJob[];
  invoices: ReportInputInvoice[];
}): BusinessReportData {
  const currency = (targetCurrency || "NGN").toUpperCase();
  const msDay = 24 * 60 * 60 * 1000;
  const endOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999
  );

  interface Bucket {
    label: string;
    start: Date;
    end: Date;
  }

  const buckets: Bucket[] = [];
  let selectedStart: Date;
  let selectedEnd: Date;
  let prevStart: Date;
  let prevEnd: Date;
  let currentPeriodLabel: string;
  let previousPeriodLabel: string;

  if (period === "weekly") {
    for (let i = 7; i >= 0; i--) {
      const bucketEnd = new Date(endOfToday.getTime() - i * 7 * msDay);
      const bucketStart = new Date(bucketEnd.getTime() - 7 * msDay + 1);
      buckets.push({
        label: i === 0 ? "This wk" : i === 1 ? "Last wk" : formatShortDayMonth(bucketStart),
        start: bucketStart,
        end: bucketEnd,
      });
    }
    selectedStart = buckets[buckets.length - 1].start;
    selectedEnd = buckets[buckets.length - 1].end;
    prevStart = buckets[buckets.length - 2].start;
    prevEnd = buckets[buckets.length - 2].end;
    currentPeriodLabel = "This week";
    previousPeriodLabel = "last week";
  } else if (period === "monthly") {
    for (let i = 5; i >= 0; i--) {
      const monthDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const start = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1, 0, 0, 0, 0);
      const end = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0, 23, 59, 59, 999);
      buckets.push({
        label: i === 0 ? "This mo" : formatShortMonth(start),
        start,
        end,
      });
    }
    selectedStart = buckets[buckets.length - 1].start;
    selectedEnd = buckets[buckets.length - 1].end;
    prevStart = buckets[buckets.length - 2].start;
    prevEnd = buckets[buckets.length - 2].end;
    currentPeriodLabel = "This month";
    previousPeriodLabel = "last month";
  } else if (period === "quarterly") {
    const currentQ = Math.floor(now.getMonth() / 3);
    for (let i = 3; i >= 0; i--) {
      const targetQuarterIndex = now.getFullYear() * 4 + currentQ - i;
      const year = Math.floor(targetQuarterIndex / 4);
      const qIdx = ((targetQuarterIndex % 4) + 4) % 4;
      const startMonth = qIdx * 3;
      const start = new Date(year, startMonth, 1, 0, 0, 0, 0);
      const end = new Date(year, startMonth + 3, 0, 23, 59, 59, 999);
      buckets.push({
        label: i === 0 ? "This Qtr" : formatQuarterLabel(start),
        start,
        end,
      });
    }
    selectedStart = buckets[buckets.length - 1].start;
    selectedEnd = buckets[buckets.length - 1].end;
    prevStart = buckets[buckets.length - 2].start;
    prevEnd = buckets[buckets.length - 2].end;
    currentPeriodLabel = "This quarter";
    previousPeriodLabel = "last quarter";
  } else if (period === "yearly") {
    for (let i = 3; i >= 0; i--) {
      const year = now.getFullYear() - i;
      const start = new Date(year, 0, 1, 0, 0, 0, 0);
      const end = new Date(year, 11, 31, 23, 59, 59, 999);
      buckets.push({
        label: String(year),
        start,
        end,
      });
    }
    selectedStart = buckets[buckets.length - 1].start;
    selectedEnd = buckets[buckets.length - 1].end;
    prevStart = buckets[buckets.length - 2].start;
    prevEnd = buckets[buckets.length - 2].end;
    currentPeriodLabel = String(now.getFullYear());
    previousPeriodLabel = String(now.getFullYear() - 1);
  } else {
    // Custom date range (defaults to last 30 days if omitted)
    const defaultStart = new Date(endOfToday.getTime() - 29 * msDay);
    const rawStart = customStart ? toDate(customStart) : defaultStart;
    const rawEnd = customEnd ? toDate(customEnd) : endOfToday;

    const sDate = Number.isNaN(rawStart.getTime()) ? defaultStart : rawStart;
    const eDate = Number.isNaN(rawEnd.getTime()) ? endOfToday : rawEnd;

    const orderedStart = sDate <= eDate ? sDate : eDate;
    const orderedEnd = sDate <= eDate ? eDate : sDate;

    selectedStart = new Date(
      orderedStart.getFullYear(),
      orderedStart.getMonth(),
      orderedStart.getDate(),
      0,
      0,
      0,
      0
    );
    selectedEnd = new Date(
      orderedEnd.getFullYear(),
      orderedEnd.getMonth(),
      orderedEnd.getDate(),
      23,
      59,
      59,
      999
    );

    const spanMs = Math.max(msDay, selectedEnd.getTime() - selectedStart.getTime() + 1);
    prevEnd = new Date(selectedStart.getTime() - 1);
    prevStart = new Date(selectedStart.getTime() - spanMs);

    const totalDays = Math.max(1, Math.round(spanMs / msDay));
    const bucketCount = Math.min(7, totalDays);
    const stepMs = spanMs / bucketCount;

    for (let i = 0; i < bucketCount; i++) {
      const bStart = new Date(selectedStart.getTime() + Math.floor(i * stepMs));
      const bEnd =
        i === bucketCount - 1
          ? selectedEnd
          : new Date(selectedStart.getTime() + Math.floor((i + 1) * stepMs) - 1);
      buckets.push({
        label: formatShortDayMonth(bStart),
        start: bStart,
        end: bEnd,
      });
    }

    currentPeriodLabel = `${formatShortDayMonth(selectedStart)} – ${formatShortDayMonth(selectedEnd)}`;
    previousPeriodLabel = "prior period";
  }

  const paidInvoices = invoices.filter((i) => i.status === "PAID");
  const isCustom = period === "custom";

  const scopedPaidInvoices = isCustom
    ? paidInvoices.filter((inv) => {
        const dt = getInvoiceEffectiveDate(inv);
        return dt >= selectedStart && dt <= selectedEnd;
      })
    : paidInvoices;

  const scopedInvoicesForCsv = isCustom
    ? invoices.filter((inv) => {
        const dt = getInvoiceEffectiveDate(inv);
        return dt >= selectedStart && dt <= selectedEnd;
      })
    : invoices;

  const waitingInvoices = invoices.filter(
    (i) => i.status === "DRAFT" || i.status === "SENT" || i.status === "OVERDUE"
  );
  const overdueInvoices = invoices.filter((i) => i.status === "OVERDUE");

  const series: ReportSeriesPoint[] = buckets.map((bucket) => {
    let paidAmount = 0;
    let invoiceCount = 0;
    for (const inv of paidInvoices) {
      const dt = getInvoiceEffectiveDate(inv);
      if (dt >= bucket.start && dt <= bucket.end) {
        paidAmount += convertCurrency(inv.total, inv.currency, currency);
        invoiceCount += 1;
      }
    }

    let quotedAmount = 0;
    for (const q of quotes) {
      if (q.status === "DECLINED" || q.status === "DRAFT") continue;
      const dt = toDate(q.sentAt || q.createdAt);
      if (dt >= bucket.start && dt <= bucket.end) {
        quotedAmount += convertCurrency(q.total, q.currency, currency);
      }
    }

    return {
      label: bucket.label,
      paidAmount,
      quotedAmount,
      paidFormatted: formatAmount(paidAmount, currency),
      quotedFormatted: formatAmount(quotedAmount, currency),
      invoiceCount,
    };
  });

  const currentCollected = paidInvoices.reduce((sum, inv) => {
    const dt = getInvoiceEffectiveDate(inv);
    if (dt >= selectedStart && dt <= selectedEnd) {
      return sum + convertCurrency(inv.total, inv.currency, currency);
    }
    return sum;
  }, 0);

  const previousCollected = paidInvoices.reduce((sum, inv) => {
    const dt = getInvoiceEffectiveDate(inv);
    if (dt >= prevStart && dt <= prevEnd) {
      return sum + convertCurrency(inv.total, inv.currency, currency);
    }
    return sum;
  }, 0);

  let collectedChangePct: number | null = null;
  if (previousCollected > 0) {
    collectedChangePct = Math.round(
      ((currentCollected - previousCollected) / previousCollected) * 100
    );
  } else if (currentCollected > 0) {
    collectedChangePct = 100;
  }

  const allTimeCollected = paidInvoices.reduce(
    (sum, inv) => sum + convertCurrency(inv.total, inv.currency, currency),
    0
  );
  const waitingAmount = waitingInvoices.reduce(
    (sum, inv) => sum + convertCurrency(inv.total, inv.currency, currency),
    0
  );
  const overdueAmount = overdueInvoices.reduce(
    (sum, inv) => sum + convertCurrency(inv.total, inv.currency, currency),
    0
  );

  const currentRequestsCount = leads.filter((l) => {
    const dt = toDate(l.createdAt);
    return dt >= selectedStart && dt <= selectedEnd;
  }).length;

  const previousRequestsCount = leads.filter((l) => {
    const dt = toDate(l.createdAt);
    return dt >= prevStart && dt <= prevEnd;
  }).length;

  const scopedQuotes = isCustom
    ? quotes.filter((q) => {
        const dt = toDate(q.sentAt || q.createdAt);
        return dt >= selectedStart && dt <= selectedEnd;
      })
    : quotes;

  const sentOrDecidedQuotes = scopedQuotes.filter((q) => q.status !== "DRAFT");
  const acceptedQuotes = scopedQuotes.filter((q) => q.status === "ACCEPTED");
  const quoteAcceptanceRate =
    sentOrDecidedQuotes.length > 0
      ? Math.round((acceptedQuotes.length / sentOrDecidedQuotes.length) * 100)
      : 0;

  const completedWorkCount = jobs.filter((j) => {
    if (j.status !== "COMPLETE") return false;
    const dt = toDate(j.completedAt || j.createdAt);
    return dt >= selectedStart && dt <= selectedEnd;
  }).length;

  let onlinePaidAmount = 0;
  let onlinePaidCount = 0;
  let manualPaidAmount = 0;
  let manualPaidCount = 0;

  for (const inv of scopedPaidInvoices) {
    const converted = convertCurrency(inv.total, inv.currency, currency);
    if (inv.gatewayPaymentId || inv.paymentReference) {
      onlinePaidAmount += converted;
      onlinePaidCount += 1;
    } else {
      manualPaidAmount += converted;
      manualPaidCount += 1;
    }
  }

  const serviceTotals = new Map<string, { count: number; revenueAmount: number }>();
  for (const inv of scopedPaidInvoices) {
    let parsedItems: Array<{ description?: string; quantity?: number; lineTotalPence?: number }> = [];
    try {
      parsedItems = JSON.parse(inv.lineItems);
    } catch {
      parsedItems = [];
    }

    if (!Array.isArray(parsedItems) || parsedItems.length === 0) continue;

    for (const item of parsedItems) {
      const rawName = (item.description || "").trim();
      if (!rawName) continue;
      const cleanedName =
        rawName.replace(/^(Upfront Deposit|Final Balance)\s*\([^)]*\)\s*[—-]\s*/i, "").trim() ||
        rawName;
      const itemConverted = convertCurrency(
        Number(item.lineTotalPence) || 0,
        inv.currency,
        currency
      );
      const curr = serviceTotals.get(cleanedName) ?? { count: 0, revenueAmount: 0 };
      curr.count += Math.max(1, Math.round(Number(item.quantity) || 1));
      curr.revenueAmount += itemConverted;
      serviceTotals.set(cleanedName, curr);
    }
  }

  const topServices: TopServiceRow[] = Array.from(serviceTotals.entries())
    .map(([name, val]) => ({
      name,
      count: val.count,
      revenueAmount: val.revenueAmount,
      revenueFormatted: formatAmount(val.revenueAmount, currency),
    }))
    .sort((a, b) => b.revenueAmount - a.revenueAmount)
    .slice(0, 5);

  const totalBilled = allTimeCollected + waitingAmount;
  const collectionRatePct =
    totalBilled > 0 ? Math.round((allTimeCollected / totalBilled) * 100) : 0;
  const paidInvoiceCount = scopedPaidInvoices.length;
  const paidSumForAvg = scopedPaidInvoices.reduce(
    (sum, inv) => sum + convertCurrency(inv.total, inv.currency, currency),
    0
  );
  const averageSaleAmount =
    paidInvoiceCount > 0 ? Math.round(paidSumForAvg / paidInvoiceCount) : 0;

  const customerMap = new Map<
    string,
    { name: string; email: string; paidCount: number; revenueAmount: number }
  >();
  for (const inv of scopedPaidInvoices) {
    const key = (inv.customerEmail || inv.customerName).trim().toLowerCase();
    if (!key) continue;
    const prev = customerMap.get(key) ?? {
      name: inv.customerName,
      email: inv.customerEmail || "",
      paidCount: 0,
      revenueAmount: 0,
    };
    prev.paidCount += 1;
    prev.revenueAmount += convertCurrency(inv.total, inv.currency, currency);
    customerMap.set(key, prev);
  }
  const uniqueCustomerCount = customerMap.size;
  const repeatCustomerCount = Array.from(customerMap.values()).filter(
    (c) => c.paidCount >= 2
  ).length;
  const topCustomers: TopCustomerRow[] = Array.from(customerMap.values())
    .sort((a, b) => b.revenueAmount - a.revenueAmount)
    .slice(0, 5)
    .map((c) => ({
      ...c,
      revenueFormatted: formatAmount(c.revenueAmount, currency),
    }));

  const csvRows: ReportCsvRow[] = scopedInvoicesForCsv.slice(0, 200).map((inv) => ({
    invoiceNumber: inv.invoiceNumber,
    customerName: inv.customerName,
    paymentPhase: inv.paymentPhase || "FULL",
    status: inv.status,
    currency: inv.currency,
    amountFormatted: formatAmount(inv.total, inv.currency),
    dateIso: getInvoiceEffectiveDate(inv).toISOString().slice(0, 10),
  }));

  return {
    period,
    currency,
    currentPeriodLabel,
    previousPeriodLabel,
    currentCollected,
    previousCollected,
    collectedChangePct,
    allTimeCollected,
    collectionRatePct,
    averageSaleAmount,
    paidInvoiceCount,
    uniqueCustomerCount,
    repeatCustomerCount,
    waitingAmount,
    waitingCount: waitingInvoices.length,
    overdueAmount,
    overdueCount: overdueInvoices.length,
    currentRequestsCount,
    previousRequestsCount,
    quotesSentCount: sentOrDecidedQuotes.length,
    quotesAcceptedCount: acceptedQuotes.length,
    quoteAcceptanceRate,
    completedWorkCount,
    onlinePaidAmount,
    onlinePaidCount,
    manualPaidAmount,
    manualPaidCount,
    series,
    topServices,
    topCustomers,
    csvRows,
  };
}
