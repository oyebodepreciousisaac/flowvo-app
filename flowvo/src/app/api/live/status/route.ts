import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

interface LiveCountRow {
  unreadNotifications: bigint | number;
  newLeads: bigint | number;
  openQuotes: bigint | number;
  inProgressJobs: bigint | number;
  unpaidInvoices: bigint | number;
}

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const businessId = session.user.businessId;

  try {
    // Sequential 2-query check keeps Neon pool concurrency to 1 connection per poll
    const recentActivities = await prisma.activityLog.findMany({
      where: { businessId, notificationDismissed: false },
      orderBy: { occurredAt: "desc" },
      take: 8,
      select: {
        id: true,
        eventType: true,
        status: true,
        entityType: true,
        entityId: true,
        leadId: true,
        quoteId: true,
        jobId: true,
        invoiceId: true,
        detail: true,
        notificationRead: true,
        occurredAt: true,
      },
    });

    const countRows = await prisma.$queryRaw<LiveCountRow[]>`
      SELECT
        (SELECT COUNT(*) FROM "ActivityLog" WHERE "businessId" = ${businessId} AND "notificationDismissed" = false AND "notificationRead" = false) AS "unreadNotifications",
        (SELECT COUNT(*) FROM "Lead" WHERE "businessId" = ${businessId} AND "status" = 'NEW') AS "newLeads",
        (SELECT COUNT(*) FROM "Quote" WHERE "businessId" = ${businessId} AND "status" = 'SENT') AS "openQuotes",
        (SELECT COUNT(*) FROM "Job" WHERE "businessId" = ${businessId} AND "status" = 'IN_PROGRESS') AS "inProgressJobs",
        (SELECT COUNT(*) FROM "Invoice" WHERE "businessId" = ${businessId} AND "status" IN ('DRAFT', 'SENT', 'OVERDUE')) AS "unpaidInvoices"
    `;

    const row = countRows[0];
    const unreadNotifications = Number(row?.unreadNotifications ?? 0);
    const newLeads = Number(row?.newLeads ?? 0);
    const openQuotes = Number(row?.openQuotes ?? 0);
    const inProgressJobs = Number(row?.inProgressJobs ?? 0);
    const unpaidInvoices = Number(row?.unpaidInvoices ?? 0);

    const latestActivity = recentActivities[0] ?? null;

    // Fingerprint string: changes whenever the latest log or any core count changes
    const fingerprint = `${latestActivity?.id || "none"}_${latestActivity?.occurredAt?.getTime() || 0}_${unreadNotifications}_${newLeads}_${openQuotes}_${inProgressJobs}_${unpaidInvoices}`;

    return NextResponse.json({
      ok: true,
      timestamp: Date.now(),
      fingerprint,
      latestActivity,
      recentActivities,
      counts: {
        unreadNotifications,
        newLeads,
        openQuotes,
        inProgressJobs,
        unpaidInvoices,
      },
    });
  } catch (error) {
    console.error("Live status check error:", error);
    return NextResponse.json(
      { error: "Failed to fetch live status" },
      { status: 500 }
    );
  }
}
