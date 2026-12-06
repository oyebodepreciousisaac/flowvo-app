import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Database, ShieldCheck } from "lucide-react";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getPlatformAdminSession, isPlatformAdminEmail } from "@/lib/platform-admin";
import { SettlevoLogo } from "@/components/brand/SettlevoLogo";
import { AdminLogoutButton } from "./AdminLogoutButton";
import {
  AdminDashboardClient,
  type AdminActivityItem,
  type AdminBusinessItem,
} from "./AdminDashboardClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Platform Admin Console — Settlevo",
  description: "Owner telemetry across registered Settlevo users, businesses, operations, and payment volume.",
};

export default async function PlatformAdminPage({
  searchParams,
}: {
  searchParams?: Promise<{ includeTests?: string }>;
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

  const resolvedParams = searchParams ? await searchParams : {};
  const includeTests = resolvedParams.includeTests === "1";

  const signedInActor = adminSession?.username
    ? `admin:${adminSession.username}`
    : tenantSession?.user.email ?? "owner";

  // Sequential lean queries keep DB connection pool usage low and deterministic
  const totalAllBusinesses = await prisma.business.count();

  const businesses = await prisma.business.findMany({
    where: includeTests ? undefined : { users: { some: {} } },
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
        where: { notificationDismissed: false },
        orderBy: { occurredAt: "desc" },
        take: 10,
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

  const businessIds = businesses.map((b) => b.id);
  const orphanTestCount = includeTests
    ? 0
    : Math.max(0, totalAllBusinesses - businesses.length);

  const invoiceAggregates =
    businessIds.length > 0
      ? await prisma.invoice.groupBy({
          by: ["businessId", "status", "currency"],
          where: { businessId: { in: businessIds } },
          _sum: { total: true },
          _count: { _all: true },
        })
      : [];

  const recentActivities =
    businessIds.length > 0
      ? await prisma.activityLog.findMany({
          where: {
            businessId: { in: businessIds },
            notificationDismissed: false,
          },
          orderBy: { occurredAt: "desc" },
          take: 80,
          select: {
            id: true,
            businessId: true,
            eventType: true,
            entityType: true,
            status: true,
            detail: true,
            occurredAt: true,
          },
        })
      : [];

  const perBusinessInvoices = new Map<
    string,
    {
      paid: Array<{ total: number; currency: string }>;
      unpaid: Array<{ total: number; currency: string }>;
      paidCount: number;
      unpaidCount: number;
    }
  >();

  for (const row of invoiceAggregates) {
    const sumTotal = row._sum.total ?? 0;
    const count = row._count._all;

    let bucket = perBusinessInvoices.get(row.businessId);
    if (!bucket) {
      bucket = { paid: [], unpaid: [], paidCount: 0, unpaidCount: 0 };
      perBusinessInvoices.set(row.businessId, bucket);
    }

    if (row.status === "PAID") {
      bucket.paidCount += count;
      bucket.paid.push({ total: sumTotal, currency: row.currency });
    } else if (row.status === "DRAFT" || row.status === "SENT" || row.status === "OVERDUE") {
      bucket.unpaidCount += count;
      bucket.unpaid.push({ total: sumTotal, currency: row.currency });
    }
  }

  const businessLookup = new Map<
    string,
    { name: string; slug: string; ownerName: string }
  >();

  const serializedBusinesses: AdminBusinessItem[] = businesses.map((biz) => {
    const invBucket = perBusinessInvoices.get(biz.id);
    const ownerName = biz.users[0]?.name?.trim() || biz.users[0]?.email || biz.email;
    businessLookup.set(biz.id, { name: biz.name, slug: biz.slug, ownerName });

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

  const serializedActivities: AdminActivityItem[] = recentActivities.map((act) => {
    const meta = businessLookup.get(act.businessId);
    return {
      id: act.id,
      businessId: act.businessId,
      businessName: meta?.name ?? "Workspace",
      businessSlug: meta?.slug ?? "",
      ownerName: meta?.ownerName ?? "Owner",
      eventType: act.eventType,
      entityType: act.entityType,
      status: act.status,
      detail: act.detail,
      occurredAt: act.occurredAt.toISOString(),
    };
  });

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
              Settlevo Platform Telemetry
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-text-secondary)]">
              Authenticated as{" "}
              <span className="font-mono font-medium text-[var(--color-text)]">
                {signedInActor}
              </span>
              . Search registered users, inspect business operations, and track live payment volume.
            </p>
          </div>
        </div>

        <AdminDashboardClient
          businesses={serializedBusinesses}
          activities={serializedActivities}
          includeTests={includeTests}
          orphanTestCount={orphanTestCount}
        />

        {/* Direct DB Reference */}
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-3 shadow-xs">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[var(--color-primary)]" />
            <h2 className="text-sm font-bold text-[var(--color-text)]">
              Direct Database Inspection
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[var(--color-surface-muted)] border border-[var(--color-border)]">
              <p className="font-semibold text-[var(--color-text)]">1. Neon Cloud Console</p>
              <p className="text-[var(--color-text-secondary)] mt-0.5">
                Log into console.neon.tech, open your Settlevo database project, and click{" "}
                <strong>Tables</strong> or <strong>SQL Editor</strong>.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[var(--color-surface-muted)] border border-[var(--color-border)]">
              <p className="font-semibold text-[var(--color-text)]">2. Local Prisma Studio</p>
              <p className="text-[var(--color-text-secondary)] mt-0.5">
                Run{" "}
                <code className="font-mono bg-[var(--color-surface)] px-1 py-0.5 rounded">
                  npx prisma studio
                </code>{" "}
                inside{" "}
                <code className="font-mono bg-[var(--color-surface)] px-1 py-0.5 rounded">
                  flowvo/
                </code>{" "}
                to inspect raw rows locally.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
