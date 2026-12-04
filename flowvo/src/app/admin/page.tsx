import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  Briefcase,
  Building2,
  CreditCard,
  Database,
  FileText,
  Receipt,
  ShieldCheck,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getPlatformAdminSession, isPlatformAdminEmail } from "@/lib/platform-admin";
import {
  BUSINESS_CATEGORY_CONFIGS,
  type BusinessCategory,
} from "@/lib/business-presets";
import {
  calculateMultiCurrencyTotals,
  formatAmount,
} from "@/lib/currency";
import { SettlevoLogo } from "@/components/brand/SettlevoLogo";
import { AdminLogoutButton } from "./AdminLogoutButton";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Platform Admin Console — Settlevo",
  description: "Owner telemetry across Settlevo businesses, users, and processed payment volume.",
};

function getCategoryLabel(category: string): string {
  const key = category as BusinessCategory;
  return BUSINESS_CATEGORY_CONFIGS[key]?.shortName ?? category;
}

function formatDateShort(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export default async function PlatformAdminPage() {
  const adminSession = await getPlatformAdminSession();
  const authorizedViaAdminLogin = Boolean(adminSession?.username);

  // Only query workspace session if not already authenticated via standalone admin cookie
  const tenantSession = authorizedViaAdminLogin ? null : await getCurrentSession();
  const authorizedViaOwnerEmail = Boolean(
    tenantSession && isPlatformAdminEmail(tenantSession.user.email)
  );

  if (!authorizedViaAdminLogin && !authorizedViaOwnerEmail) {
    redirect("/admin/login");
  }

  const signedInActor = adminSession?.username
    ? `admin:${adminSession.username}`
    : tenantSession?.user.email ?? "owner";

  // Execute only 3 lean queries sequentially so the connection pool is never saturated on load
  const businesses = await prisma.business.findMany({
    orderBy: { createdAt: "desc" },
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
      createdAt: true,
      users: {
        take: 1,
        orderBy: { createdAt: "asc" },
        select: {
          email: true,
          name: true,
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
    },
  });

  const invoiceAggregates = await prisma.invoice.groupBy({
    by: ["businessId", "status", "currency"],
    _sum: { total: true },
    _count: { _all: true },
  });

  const recentActivities = await prisma.activityLog.findMany({
    where: { notificationDismissed: false },
    orderBy: { occurredAt: "desc" },
    take: 20,
    select: {
      id: true,
      eventType: true,
      entityType: true,
      detail: true,
      occurredAt: true,
      business: {
        select: {
          name: true,
          slug: true,
        },
      },
    },
  });

  let totalUsers = 0;
  let totalLeads = 0;
  let totalQuotes = 0;
  let totalJobs = 0;
  for (const biz of businesses) {
    totalUsers += biz._count.users;
    totalLeads += biz._count.leads;
    totalQuotes += biz._count.quotes;
    totalJobs += biz._count.jobs;
  }

  const paidItems: Array<{ total: number; currency: string }> = [];
  const unpaidItems: Array<{ total: number; currency: string }> = [];
  const perBusinessInvoices = new Map<
    string,
    {
      paid: Array<{ total: number; currency: string }>;
      unpaid: Array<{ total: number; currency: string }>;
      paidCount: number;
    }
  >();

  let totalInvoices = 0;
  let paidInvoiceCount = 0;
  let unpaidInvoiceCount = 0;

  for (const row of invoiceAggregates) {
    const sumTotal = row._sum.total ?? 0;
    const count = row._count._all;
    totalInvoices += count;

    let bucket = perBusinessInvoices.get(row.businessId);
    if (!bucket) {
      bucket = { paid: [], unpaid: [], paidCount: 0 };
      perBusinessInvoices.set(row.businessId, bucket);
    }

    if (row.status === "PAID") {
      paidInvoiceCount += count;
      paidItems.push({ total: sumTotal, currency: row.currency });
      bucket.paid.push({ total: sumTotal, currency: row.currency });
      bucket.paidCount += count;
    } else if (row.status === "DRAFT" || row.status === "SENT" || row.status === "OVERDUE") {
      unpaidInvoiceCount += count;
      unpaidItems.push({ total: sumTotal, currency: row.currency });
      bucket.unpaid.push({ total: sumTotal, currency: row.currency });
    }
  }

  const paidInNgn = calculateMultiCurrencyTotals(paidItems, "NGN");
  const paidInUsd = calculateMultiCurrencyTotals(paidItems, "USD");
  const unpaidInNgn = calculateMultiCurrencyTotals(unpaidItems, "NGN");
  const unpaidInUsd = calculateMultiCurrencyTotals(unpaidItems, "USD");

  const categoryCounts = new Map<string, number>();
  let onlineCheckoutCount = 0;
  for (const biz of businesses) {
    categoryCounts.set(
      biz.businessCategory,
      (categoryCounts.get(biz.businessCategory) ?? 0) + 1
    );
    if (biz.paymentsEnabled && biz.paymentGateway !== "MANUAL") {
      onlineCheckoutCount += 1;
    }
  }

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)]">
      {/* Standalone Top Bar */}
      <header className="border-b border-[var(--color-border)] bg-[var(--color-surface)] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <SettlevoLogo variant="full" size={28} />
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--color-primary-subtle)] text-[var(--color-primary)] text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Platform Owner Console</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={tenantSession ? "/dashboard" : "/login"}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] hover:bg-[var(--color-border)]/40 text-xs sm:text-sm font-semibold text-[var(--color-text)] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{tenantSession ? "Workspace" : "Business Login"}</span>
            </Link>
            {authorizedViaAdminLogin && <AdminLogoutButton />}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Header Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 shadow-xs">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[var(--color-primary-subtle)] text-[var(--color-primary)] text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Platform Owner Console</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-text)]">
              Settlevo System Telemetry
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-text-secondary)]">
              Authenticated as <span className="font-mono font-medium text-[var(--color-text)]">{signedInActor}</span>. Live platform-wide metrics across all registered businesses and invoices.
            </p>
          </div>
        </div>

        {/* Primary KPI Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-2 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              <span>Businesses &amp; Users</span>
              <Building2 className="w-4 h-4 text-[var(--color-primary)]" />
            </div>
            <p className="text-2xl font-bold text-[var(--color-text)]">
              {businesses.length}{" "}
              <span className="text-sm font-medium text-[var(--color-text-muted)]">
                {businesses.length === 1 ? "business" : "businesses"}
              </span>
            </p>
            <p className="text-xs text-[var(--color-text-secondary)]">
              {totalUsers} user {totalUsers === 1 ? "account" : "accounts"} · {onlineCheckoutCount} online checkout enabled
            </p>
          </div>

          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-2 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              <span>Paid Money Processed</span>
              <Wallet className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-2xl font-bold text-[var(--color-text)]">
              {formatAmount(paidInUsd.convertedTotal, "USD")}
            </p>
            <p className="text-xs text-[var(--color-text-secondary)]">
              ≈ {formatAmount(paidInNgn.convertedTotal, "NGN")} across {paidInvoiceCount} paid{" "}
              {paidInvoiceCount === 1 ? "invoice" : "invoices"}
            </p>
          </div>

          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-2 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              <span>Pending / Unpaid</span>
              <TrendingUp className="w-4 h-4 text-amber-600" />
            </div>
            <p className="text-2xl font-bold text-[var(--color-text)]">
              {formatAmount(unpaidInUsd.convertedTotal, "USD")}
            </p>
            <p className="text-xs text-[var(--color-text-secondary)]">
              ≈ {formatAmount(unpaidInNgn.convertedTotal, "NGN")} across {unpaidInvoiceCount} open{" "}
              {unpaidInvoiceCount === 1 ? "invoice" : "invoices"}
            </p>
          </div>

          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-2 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              <span>Total Platform Activity</span>
              <Receipt className="w-4 h-4 text-[var(--color-primary)]" />
            </div>
            <p className="text-2xl font-bold text-[var(--color-text)]">
              {totalInvoices}{" "}
              <span className="text-sm font-medium text-[var(--color-text-muted)]">
                invoices
              </span>
            </p>
            <p className="text-xs text-[var(--color-text-secondary)]">
              {totalLeads} requests · {totalQuotes} quotes · {totalJobs} work items
            </p>
          </div>
        </div>

        {/* Currency Breakdown & Category Mix */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-3 shadow-xs">
            <div className="flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[var(--color-primary)]" />
              <h2 className="text-sm font-bold text-[var(--color-text)]">
                Paid Volume by Native Currency
              </h2>
            </div>
            {paidInUsd.currencies.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)]">
                No paid invoices recorded yet across any currency.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {paidInUsd.currencies.map((code) => (
                  <div
                    key={code}
                    className="px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)]"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      {code}
                    </p>
                    <p className="text-sm font-bold text-[var(--color-text)]">
                      {formatAmount(paidInUsd.byCurrency[code] ?? 0, code)}
                    </p>
                  </div>
                ))}
              </div>
            )}
            <p className="text-[11px] text-[var(--color-text-muted)]">
              Cross-currency USD/NGN summary uses reference FX conversion rates; native currency chips show exact ledger totals.
            </p>
          </div>

          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-3 shadow-xs">
            <div className="flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-[var(--color-primary)]" />
              <h2 className="text-sm font-bold text-[var(--color-text)]">
                Business Category Adoption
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
                      {categoryCounts.get(cat) ?? 0}
                    </span>
                  </div>
                )
              )}
            </div>
          </div>
        </div>

        {/* Registered Businesses Directory */}
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-[var(--color-border)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--color-primary)]" />
              <h2 className="text-sm font-bold text-[var(--color-text)]">
                Registered Businesses ({businesses.length})
              </h2>
            </div>
            <span className="text-xs text-[var(--color-text-muted)]">
              Newest first
            </span>
          </div>

          {businesses.length === 0 ? (
            <div className="p-6 text-center text-sm text-[var(--color-text-muted)]">
              No businesses registered yet.
            </div>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="md:hidden divide-y divide-[var(--color-border)]">
                {businesses.map((biz) => {
                  const invBucket = perBusinessInvoices.get(biz.id);
                  const bizPaid = calculateMultiCurrencyTotals(
                    invBucket?.paid ?? [],
                    biz.currency
                  );
                  const ownerEmail = biz.users[0]?.email ?? biz.email;

                  return (
                    <div key={biz.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-[var(--color-text)] truncate">
                            {biz.name}
                          </p>
                          <p className="text-xs text-[var(--color-text-muted)] truncate">
                            {ownerEmail} · /enquiry/{biz.slug}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--color-surface-muted)] border border-[var(--color-border)] text-[var(--color-text-secondary)] shrink-0">
                          {getCategoryLabel(biz.businessCategory)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[var(--color-text-secondary)]">
                          {biz.currency} ·{" "}
                          {biz.paymentsEnabled && biz.paymentGateway !== "MANUAL"
                            ? biz.paymentGateway
                            : "Manual Bank"}
                        </span>
                        <span className="font-bold text-emerald-700 dark:text-emerald-400">
                          {formatAmount(bizPaid.convertedTotal, biz.currency)} paid
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)]">
                        <span>
                          {biz._count.leads} req · {biz._count.quotes} qts · {biz._count.jobs} work ·{" "}
                          {biz._count.invoices} inv
                        </span>
                        <span>Joined {formatDateShort(biz.createdAt)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      <th className="py-3 px-5">Business / Owner</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">Checkout</th>
                      <th className="py-3 px-4">Pipeline</th>
                      <th className="py-3 px-4 text-right">Paid Volume</th>
                      <th className="py-3 px-5 text-right">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)] text-sm">
                    {businesses.map((biz) => {
                      const invBucket = perBusinessInvoices.get(biz.id);
                      const bizPaid = calculateMultiCurrencyTotals(
                        invBucket?.paid ?? [],
                        biz.currency
                      );
                      const bizUnpaid = calculateMultiCurrencyTotals(
                        invBucket?.unpaid ?? [],
                        biz.currency
                      );
                      const ownerEmail = biz.users[0]?.email ?? biz.email;

                      return (
                        <tr
                          key={biz.id}
                          className="hover:bg-[var(--color-surface-muted)]/40 transition-colors"
                        >
                          <td className="py-3.5 px-5">
                            <p className="font-semibold text-[var(--color-text)]">
                              {biz.name}
                            </p>
                            <p className="text-xs text-[var(--color-text-muted)]">
                              {ownerEmail} · <span className="font-mono">/enquiry/{biz.slug}</span>
                            </p>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--color-surface-muted)] border border-[var(--color-border)] text-[var(--color-text-secondary)]">
                              {getCategoryLabel(biz.businessCategory)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[var(--color-text-secondary)]">
                            <span className="font-semibold">{biz.currency}</span> ·{" "}
                            {biz.paymentsEnabled && biz.paymentGateway !== "MANUAL"
                              ? biz.paymentGateway
                              : "Manual"}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[var(--color-text-secondary)]">
                            <span className="inline-flex items-center gap-1.5">
                              <FileText className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
                              {biz._count.leads}L / {biz._count.quotes}Q / {biz._count.jobs}W /{" "}
                              {biz._count.invoices}I
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <p className="font-bold text-emerald-700 dark:text-emerald-400">
                              {formatAmount(bizPaid.convertedTotal, biz.currency)}
                            </p>
                            {bizUnpaid.convertedTotal > 0 && (
                              <p className="text-[11px] text-[var(--color-text-muted)]">
                                +{formatAmount(bizUnpaid.convertedTotal, biz.currency)} open
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-5 text-right text-xs text-[var(--color-text-muted)] whitespace-nowrap">
                            {formatDateShort(biz.createdAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Recent Platform Activity + Direct DB Guide */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl overflow-hidden shadow-xs">
            <div className="px-5 py-4 border-b border-[var(--color-border)] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--color-primary)]" />
              <h2 className="text-sm font-bold text-[var(--color-text)]">
                Recent Platform Events
              </h2>
            </div>
            {recentActivities.length === 0 ? (
              <div className="p-5 text-xs text-[var(--color-text-muted)]">
                No activity recorded yet.
              </div>
            ) : (
              <ul className="divide-y divide-[var(--color-border)]">
                {recentActivities.map((item) => (
                  <li
                    key={item.id}
                    className="px-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--color-text)] truncate">
                        {item.business.name}{" "}
                        <span className="font-mono font-normal text-[var(--color-text-muted)]">
                          [{item.eventType}]
                        </span>
                      </p>
                      <p className="text-xs text-[var(--color-text-secondary)] truncate">
                        {item.detail || item.entityType}
                      </p>
                    </div>
                    <span className="text-[11px] text-[var(--color-text-muted)] shrink-0">
                      {formatDateShort(item.occurredAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-3 shadow-xs">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[var(--color-primary)]" />
              <h2 className="text-sm font-bold text-[var(--color-text)]">
                Direct Database Inspection
              </h2>
            </div>
            <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
              To inspect raw database rows directly outside this console:
            </p>
            <div className="space-y-2.5 text-xs">
              <div className="p-3 rounded-xl bg-[var(--color-surface-muted)] border border-[var(--color-border)]">
                <p className="font-semibold text-[var(--color-text)]">
                  1. Neon Cloud Console
                </p>
                <p className="text-[var(--color-text-secondary)] mt-0.5">
                  Log into console.neon.tech, open your Settlevo database project, and click <strong>Tables</strong> or <strong>SQL Editor</strong>.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[var(--color-surface-muted)] border border-[var(--color-border)]">
                <p className="font-semibold text-[var(--color-text)]">
                  2. Local Prisma Studio
                </p>
                <p className="text-[var(--color-text-secondary)] mt-0.5">
                  Run <code className="font-mono bg-[var(--color-surface)] px-1 py-0.5 rounded">npx prisma studio</code> inside <code className="font-mono bg-[var(--color-surface)] px-1 py-0.5 rounded">flowvo/</code> to browse records at localhost:5555.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
