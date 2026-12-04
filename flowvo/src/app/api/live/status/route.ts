import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const businessId = session.user.businessId;

  try {
    const [recentActivities, unreadNotifications, newLeads, openQuotes, inProgressJobs, unpaidInvoices] =
      await Promise.all([
        prisma.activityLog.findMany({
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
        }),
        prisma.activityLog.count({
          where: { businessId, notificationDismissed: false, notificationRead: false },
        }),
        prisma.lead.count({
          where: { businessId, status: "NEW" },
        }),
        prisma.quote.count({
          where: { businessId, status: "SENT" },
        }),
        prisma.job.count({
          where: { businessId, status: "IN_PROGRESS" },
        }),
        prisma.invoice.count({
          where: { businessId, status: { in: ["DRAFT", "SENT", "OVERDUE"] } },
        }),
      ]);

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
