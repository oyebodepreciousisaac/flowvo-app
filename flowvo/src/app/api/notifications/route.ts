import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isSameOrigin } from "@/lib/security";
import { formatAmount } from "@/lib/currency";
import { formatActivityNotification } from "@/lib/notification-format";

const batchActionSchema = z.object({
  action: z.enum(["mark_all_read", "clear_all"]),
});

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const businessId = session.user.businessId;
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  try {
    const [logs, unpaidInvoices, waitingQuotes] = await Promise.all([
      prisma.activityLog.findMany({
        where: { businessId, notificationDismissed: false },
        orderBy: { occurredAt: "desc" },
        take: 25,
        select: {
          id: true,
          eventType: true,
          entityType: true,
          entityId: true,
          leadId: true,
          quoteId: true,
          jobId: true,
          invoiceId: true,
          detail: true,
          notificationRead: true,
          notificationDismissed: true,
          occurredAt: true,
        },
      }),
      prisma.invoice.findMany({
        where: {
          businessId,
          status: { in: ["SENT", "OVERDUE"] },
        },
        orderBy: { dueDate: "asc" },
        take: 8,
        select: {
          id: true,
          invoiceNumber: true,
          customerName: true,
          customerEmail: true,
          total: true,
          currency: true,
          status: true,
          dueDate: true,
          lead: { select: { phone: true } },
        },
      }),
      prisma.quote.findMany({
        where: {
          businessId,
          status: "SENT",
          sentAt: { lt: oneDayAgo },
        },
        orderBy: { sentAt: "asc" },
        take: 6,
        select: {
          id: true,
          total: true,
          currency: true,
          sentAt: true,
          lead: { select: { customerName: true, phone: true, serviceType: true } },
        },
      }),
    ]);

    const notifications = logs.map(formatActivityNotification);
    const unreadCount = notifications.filter((n) => !n.read).length;

    const reminders = [
      ...unpaidInvoices.map((inv) => ({
        id: `inv-${inv.id}`,
        type: "invoice" as const,
        targetId: inv.id,
        title: `${inv.invoiceNumber} · ${inv.customerName}`,
        subtitle:
          inv.status === "OVERDUE"
            ? `Overdue (${formatAmount(inv.total, inv.currency)})`
            : `Waiting payment (${formatAmount(inv.total, inv.currency)})`,
        isUrgent: inv.status === "OVERDUE",
        hasPhone: Boolean(inv.lead?.phone),
        href: `/invoices/${inv.id}`,
      })),
      ...waitingQuotes.map((q) => ({
        id: `quote-${q.id}`,
        type: "quote" as const,
        targetId: q.id,
        title: `${q.lead.customerName} · ${q.lead.serviceType}`,
        subtitle: `Quote waiting reply (${formatAmount(q.total, q.currency)})`,
        isUrgent: false,
        hasPhone: Boolean(q.lead.phone),
        href: `/quotes/${q.id}`,
      })),
    ];

    return NextResponse.json({
      ok: true,
      notifications,
      unreadCount,
      reminders,
    });
  } catch (error) {
    console.error("Failed to fetch notifications:", error);
    return NextResponse.json(
      { error: "Failed to load notifications" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = batchActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid action" }, { status: 422 });
  }

  const businessId = session.user.businessId;

  if (parsed.data.action === "mark_all_read") {
    await prisma.activityLog.updateMany({
      where: { businessId, notificationDismissed: false, notificationRead: false },
      data: { notificationRead: true },
    });
  } else {
    await prisma.activityLog.updateMany({
      where: { businessId, notificationDismissed: false },
      data: { notificationDismissed: true, notificationRead: true },
    });
  }

  return NextResponse.json({ ok: true });
}
