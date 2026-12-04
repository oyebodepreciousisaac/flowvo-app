import { convertCurrency, formatAmount } from "@/lib/currency";

export type ReportPeriod = "weekly" | "monthly";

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
  createdAt: Date;
}

export interface ReportInputQuote {
  id: string;
  total: number;
  currency: string;
  status: string;
  sentAt: Date | null;
  acceptedAt: Date | null;
  createdAt: Date;
}

export interface ReportInputJob {
  id: string;
  status: string;
  completedAt: Date | null;
  createdAt: Date;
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
  paidAt: Date | null;
  createdAt: Date;
}

function getInvoiceEffectiveDate(inv: ReportInputInvoice): Date {
  return inv.paidAt || inv.createdAt;
}

function formatShortDayMonth(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(date);
}

function formatShortMonth(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", { month: "short", year: "2-digit" }).format(date);
}

export function buildBusinessReport({
  period,
  targetCurrency,
  now = new Date(),
  leads,
  quotes,
  jobs,
  invoices,
}: {
  period: ReportPeriod;
  targetCurrency: string;
  now?: Date;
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

  if (period === "weekly") {
    // 8 consecutive 7-day windows ending today
    for (let i = 7; i >= 0; i--) {
      const bucketEnd = new Date(endOfToday.getTime() - i * 7 * msDay);
      const bucketStart = new Date(bucketEnd.getTime() - 7 * msDay + 1);
      buckets.push({
        label: i === 0 ? "This week" : i === 1 ? "Last week" : formatShortDayMonth(bucketStart),
        start: bucketStart,
        end: bucketEnd,
      });
    }
  } else {
    // 6 calendar months ending with current month
    for (let i = 5; i >= 0; i--) {
      const monthDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const start = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1, 0, 0, 0, 0);
      const end = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0, 23, 59, 59, 999);
      buckets.push({
        label: i === 0 ? "This month" : formatShortMonth(start),
        start,
        end,
      });
    }
  }

  const currentBucket = buckets[buckets.length - 1];
  const previousBucket = buckets[buckets.length - 2];

  const paidInvoices = invoices.filter((i) => i.status === "PAID");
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
      const dt = q.sentAt || q.createdAt;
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

  const currentCollected = series[series.length - 1]?.paidAmount ?? 0;
  const previousCollected = series[series.length - 2]?.paidAmount ?? 0;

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

  const currentRequestsCount = leads.filter(
    (l) => l.createdAt >= currentBucket.start && l.createdAt <= currentBucket.end
  ).length;
  const previousRequestsCount = leads.filter(
    (l) => l.createdAt >= previousBucket.start && l.createdAt <= previousBucket.end
  ).length;

  const sentOrDecidedQuotes = quotes.filter((q) => q.status !== "DRAFT");
  const acceptedQuotes = quotes.filter((q) => q.status === "ACCEPTED");
  const quoteAcceptanceRate =
    sentOrDecidedQuotes.length > 0
      ? Math.round((acceptedQuotes.length / sentOrDecidedQuotes.length) * 100)
      : 0;

  const completedWorkCount = jobs.filter((j) => {
    if (j.status !== "COMPLETE") return false;
    const dt = j.completedAt || j.createdAt;
    return dt >= currentBucket.start && dt <= currentBucket.end;
  }).length;

  let onlinePaidAmount = 0;
  let onlinePaidCount = 0;
  let manualPaidAmount = 0;
  let manualPaidCount = 0;

  for (const inv of paidInvoices) {
    const converted = convertCurrency(inv.total, inv.currency, currency);
    if (inv.gatewayPaymentId || inv.paymentReference) {
      onlinePaidAmount += converted;
      onlinePaidCount += 1;
    } else {
      manualPaidAmount += converted;
      manualPaidCount += 1;
    }
  }

  // Top services from paid invoices' line items
  const serviceTotals = new Map<string, { count: number; revenueAmount: number }>();
  for (const inv of paidInvoices) {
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
      // Strip split-prefix if present for cleaner grouping
      const cleanedName = rawName.replace(/^(Upfront Deposit|Final Balance)\s*\([^)]*\)\s*[—-]\s*/i, "").trim() || rawName;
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
  const paidInvoiceCount = paidInvoices.length;
  const averageSaleAmount =
    paidInvoiceCount > 0 ? Math.round(allTimeCollected / paidInvoiceCount) : 0;

  // Repeat & Top Paying Customers
  const customerMap = new Map<
    string,
    { name: string; email: string; paidCount: number; revenueAmount: number }
  >();
  for (const inv of paidInvoices) {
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

  const csvRows: ReportCsvRow[] = invoices.slice(0, 200).map((inv) => ({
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
    currentPeriodLabel: currentBucket.label,
    previousPeriodLabel: previousBucket.label,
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
