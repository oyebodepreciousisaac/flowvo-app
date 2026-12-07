import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getNextInvoiceNumber, generateInvoiceToken } from "@/lib/invoice";
import { isSameOrigin } from "@/lib/security";
import { formatAmount } from "@/lib/currency";
import { computeDepositSplit } from "@/lib/quote-pricing";

const updateJobSchema = z.object({
  status: z.enum(["SCHEDULED", "IN_PROGRESS", "COMPLETE"]).optional(),
  scheduledDate: z.string().nullable().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  const job = await prisma.job.findFirst({
    where: {
      id,
      businessId: session.user.businessId,
    },
    include: {
      invoices: true,
      quote: true,
    },
  });

  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const result = updateJobSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { error: "Validation failed", fields: result.error.flatten().fieldErrors },
      { status: 422 }
    );
  }

  const { status, scheduledDate } = result.data;
  const updateData: {
    status?: string;
    completedAt?: Date | null;
    scheduledDate?: Date | null;
  } = {};

  // Status transition validation
  if (status && status !== job.status) {
    // If job is already COMPLETE, cannot revert
    if (job.status === "COMPLETE") {
      return NextResponse.json(
        { error: "Cannot change the status of an already completed job." },
        { status: 422 }
      );
    }

    // Allowed transitions: SCHEDULED -> IN_PROGRESS, SCHEDULED -> COMPLETE, IN_PROGRESS -> COMPLETE
    if (
      (job.status === "SCHEDULED" && (status === "IN_PROGRESS" || status === "COMPLETE")) ||
      (job.status === "IN_PROGRESS" && status === "COMPLETE")
    ) {
      updateData.status = status;
      if (status === "COMPLETE") {
        updateData.completedAt = new Date();
      }
    } else {
      return NextResponse.json(
        { error: `Invalid status transition from ${job.status} to ${status}.` },
        { status: 422 }
      );
    }
  }

  // Update scheduledDate with strict Date validation
  if (scheduledDate !== undefined) {
    if (scheduledDate) {
      const parsedDate = new Date(scheduledDate);
      if (Number.isNaN(parsedDate.getTime())) {
        return NextResponse.json({ error: "Invalid scheduledDate format." }, { status: 422 });
      }
      updateData.scheduledDate = parsedDate;
    } else {
      updateData.scheduledDate = null;
    }
  }

  // Execute job update and completion invoice drafting atomically
  const { updatedJob, invoice } = await prisma.$transaction(async (tx) => {
    const txJob = await tx.job.update({
      where: { id: job.id },
      data: updateData,
    });

    // Handle side-effects of COMPLETE: Auto-draft Balance Invoice (for SPLIT quotes) or Full Invoice (for ON_COMPLETE)
    const existingFullOrBalance = job.invoices.find(
      (inv) => inv.paymentPhase === "FULL" || inv.paymentPhase === "BALANCE"
    );
    let txInvoice = existingFullOrBalance ?? job.invoices[0];

    const isSplitQuote = job.quote?.billingMode === "SPLIT";
    const shouldCreateFinalInvoice =
      status === "COMPLETE" &&
      !existingFullOrBalance &&
      (isSplitQuote || job.invoices.length === 0);

    if (shouldCreateFinalInvoice) {
      const invoiceNumber = await getNextInvoiceNumber(session.user.businessId, tx);
      const dueDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // Net 30
      const invoiceCurrency = (job.currency || "NGN").toUpperCase();

      const depositInv = job.invoices.find((inv) => inv.paymentPhase === "DEPOSIT");
      const split =
        isSplitQuote && job.quote
          ? computeDepositSplit(job.quote.total, job.quote.depositPercent || 50)
          : null;

      const finalTotal = split
        ? depositInv
          ? Math.max(0, job.quote!.total - depositInv.total)
          : split.balanceAmount
        : job.quote?.total ?? job.amount;

      const finalLineItems = split
        ? JSON.stringify([
            {
              id: "balance-1",
              description: `Final Balance (${split.balancePercent}% of ${formatAmount(job.quote!.total, invoiceCurrency)}) — ${job.description}`,
              quantity: 1,
              unitPricePence: finalTotal,
              lineTotalPence: finalTotal,
            },
          ])
        : job.lineItems || "[]";

      const balanceNote = split
        ? `Remaining ${split.balancePercent}% balance after ${split.depositPercent}% upfront deposit${depositInv ? ` (${depositInv.invoiceNumber})` : ""}.`
        : null;

      txInvoice = await tx.invoice.create({
        data: {
          jobId: job.id,
          quoteId: job.quoteId,
          leadId: job.leadId,
          businessId: session.user.businessId,
          customerName: job.customerName,
          customerEmail: job.customerEmail,
          invoiceNumber,
          invoiceToken: generateInvoiceToken(),
          lineItems: finalLineItems,
          subtotal: split ? finalTotal : job.quote?.subtotal ?? job.amount,
          discountPence: split ? 0 : job.quote?.discountPence ?? 0,
          taxRateBps: split ? 0 : job.quote?.taxRateBps ?? 0,
          taxPence: split ? 0 : job.quote?.taxPence ?? 0,
          deliveryFeePence: split ? 0 : job.quote?.deliveryFeePence ?? 0,
          total: finalTotal,
          currency: invoiceCurrency,
          paymentPhase: split ? "BALANCE" : "FULL",
          notes: [balanceNote, job.quote?.notes].filter(Boolean).join("\n\n") || null,
          status: "DRAFT",
          dueDate,
        },
      });

      await tx.activityLog.create({
        data: {
          businessId: session.user.businessId,
          leadId: job.leadId,
          quoteId: job.quoteId,
          jobId: job.id,
          invoiceId: txInvoice.id,
          entityType: "invoice",
          entityId: txInvoice.id,
          eventType: "invoice.drafted",
          status: "SUCCESS",
          detail: split
            ? `Final balance invoice ${invoiceNumber} (${split.balancePercent}%) drafted (${formatAmount(finalTotal, invoiceCurrency)})`
            : `Invoice ${invoiceNumber} automatically drafted (${formatAmount(finalTotal, invoiceCurrency)})`,
        },
      });

      await tx.activityLog.create({
        data: {
          businessId: session.user.businessId,
          leadId: job.leadId,
          quoteId: job.quoteId,
          jobId: job.id,
          entityType: "job",
          entityId: job.id,
          eventType: "job.status_complete",
          status: "SUCCESS",
          detail: `Work marked complete. Invoice ${invoiceNumber} drafted.`,
        },
      });
    } else if (status === "IN_PROGRESS") {
      await tx.activityLog.create({
        data: {
          businessId: session.user.businessId,
          leadId: job.leadId,
          quoteId: job.quoteId,
          jobId: job.id,
          entityType: "job",
          entityId: job.id,
          eventType: "job.status_in_progress",
          status: "SUCCESS",
          detail: "Job marked as in progress",
        },
      });
    }

    if (scheduledDate !== undefined && scheduledDate !== (job.scheduledDate?.toISOString() ?? null)) {
      await tx.activityLog.create({
        data: {
          businessId: session.user.businessId,
          leadId: job.leadId,
          quoteId: job.quoteId,
          jobId: job.id,
          entityType: "job",
          entityId: job.id,
          eventType: "job.rescheduled",
          status: "SUCCESS",
          detail: scheduledDate
            ? `Job scheduled for ${new Date(scheduledDate).toLocaleDateString("en-GB")}`
            : "Job scheduled date cleared",
        },
      });
    }

    return { updatedJob: txJob, invoice: txInvoice };
  });

  return NextResponse.json({ ok: true, job: updatedJob, invoice });
}
