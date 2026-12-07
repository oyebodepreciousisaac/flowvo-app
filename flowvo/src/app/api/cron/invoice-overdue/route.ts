import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { timingSafeCompare } from "@/lib/security";

export async function GET(request: NextRequest) {
  return handleCron(request);
}

export async function POST(request: NextRequest) {
  return handleCron(request);
}

async function handleCron(request: NextRequest) {
  // CRON_SECRET verification
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  const xCronSecret = request.headers.get("x-cron-secret");

  const providedSecret =
    authHeader?.replace(/^Bearer\s+/i, "") ?? xCronSecret;

  if (!cronSecret) {
    if (process.env.NODE_ENV !== "test") {
      return NextResponse.json(
        { error: "CRON_SECRET not configured on server" },
        { status: 500 }
      );
    }
  } else if (!providedSecret || !timingSafeCompare(providedSecret, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Query: status = SENT AND dueDate < NOW()
  const now = new Date();

  const overdueInvoices = await prisma.invoice.findMany({
    where: {
      status: "SENT",
      dueDate: {
        lt: now,
      },
    },
    select: {
      id: true,
      businessId: true,
      leadId: true,
      quoteId: true,
      jobId: true,
      invoiceNumber: true,
      dueDate: true,
    },
    orderBy: { dueDate: "asc" },
    take: 250,
  });

  if (overdueInvoices.length === 0) {
    return NextResponse.json({
      ok: true,
      processed: 0,
      updatedCount: 0,
      updatedIds: [],
    });
  }

  const overdueIds = overdueInvoices.map((inv) => inv.id);
  const updateRes = await prisma.invoice.updateMany({
    where: {
      id: { in: overdueIds },
      status: "SENT",
    },
    data: {
      status: "OVERDUE",
    },
  });

  await prisma.activityLog.createMany({
    data: overdueInvoices.map((invoice) => ({
      businessId: invoice.businessId,
      leadId: invoice.leadId,
      quoteId: invoice.quoteId,
      jobId: invoice.jobId,
      invoiceId: invoice.id,
      entityType: "invoice",
      entityId: invoice.id,
      eventType: "invoice.overdue",
      status: "SUCCESS",
      detail: `Invoice ${invoice.invoiceNumber} marked OVERDUE (past due date ${invoice.dueDate.toISOString().split("T")[0]})`,
    })),
  });

  return NextResponse.json({
    ok: true,
    processed: overdueInvoices.length,
    updatedCount: updateRes.count,
    updatedIds: overdueIds,
  });
}
