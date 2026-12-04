import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatAmount } from "@/lib/currency";
import { broadcastLiveEvent } from "@/lib/live-channel";
import { rateLimit, getClientIp } from "@/lib/security";
import { sendPushNotificationToBusiness } from "@/lib/web-push";

const RECEIPT_LIMIT = 10;
const RECEIPT_WINDOW_MS = 60 * 60 * 1000;
const MAX_RECEIPT_DATA_URL_CHARS = 2_800_000; // ~2MB base64 image cap

const receiptSchema = z.object({
  senderName: z.string().trim().max(120).optional(),
  bankName: z.string().trim().max(120).optional(),
  reference: z.string().trim().max(120).optional(),
  note: z.string().trim().max(500).optional(),
  receiptDataUrl: z
    .string()
    .max(MAX_RECEIPT_DATA_URL_CHARS, "Receipt image is too large (max ~2MB).")
    .refine(
      (val) => /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(val),
      "Receipt must be a valid PNG, JPG, or WebP image."
    )
    .optional()
    .nullable(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: tokenOrId } = await context.params;
  const ip = getClientIp(request);

  const { allowed } = rateLimit(`receipt:${ip}:${tokenOrId}`, RECEIPT_LIMIT, RECEIPT_WINDOW_MS);
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many receipt submissions. Please try again later." },
      { status: 429 }
    );
  }

  // 1. Try finding by quoteToken (public customer receipt submission)
  let quote = await prisma.quote.findUnique({
    where: { quoteToken: tokenOrId },
    include: {
      lead: true,
      business: true,
      invoices: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  // 2. If not found by token, require active owner session for internal ID lookup
  if (!quote) {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Quote not found or unauthorized" }, { status: 404 });
    }
    quote = await prisma.quote.findFirst({
      where: {
        id: tokenOrId,
        businessId: session.user.businessId,
      },
      include: {
        lead: true,
        business: true,
        invoices: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });
  }

  if (!quote) {
    return NextResponse.json({ error: "Quote not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = receiptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", fields: parsed.error.flatten().fieldErrors },
      { status: 422 }
    );
  }

  const { senderName, bankName, reference, note, receiptDataUrl } = parsed.data;

  const invoice = quote.invoices[0];
  const currency = (quote.currency || quote.business.currency || "NGN").toUpperCase();
  const totalFormatted = formatAmount(quote.total, currency);

  const receiptDetailObj = {
    senderName: (senderName || quote.lead.customerName || "Customer").trim(),
    bankName: (bankName || "Bank Transfer").trim(),
    reference: (reference || invoice?.invoiceNumber || quote.quoteToken.slice(0, 8)).trim(),
    note: (note || "").trim(),
    receiptDataUrl: receiptDataUrl || null,
    amount: quote.total,
    currency,
    submittedAt: new Date().toISOString(),
  };

  const receiptJsonString = JSON.stringify(receiptDetailObj);

  // Store in ActivityLog
  await prisma.activityLog.create({
    data: {
      businessId: quote.businessId,
      leadId: quote.leadId,
      quoteId: quote.id,
      invoiceId: invoice?.id || null,
      entityType: "quote",
      entityId: quote.id,
      eventType: "payment.receipt_submitted",
      status: "SUCCESS",
      detail: receiptJsonString,
    },
  });

  // Also log for invoice if invoice exists
  if (invoice) {
    await prisma.activityLog.create({
      data: {
        businessId: quote.businessId,
        leadId: quote.leadId,
        quoteId: quote.id,
        invoiceId: invoice.id,
        entityType: "invoice",
        entityId: invoice.id,
        eventType: "payment.receipt_submitted",
        status: "SUCCESS",
        detail: `Bank transfer receipt submitted by ${receiptDetailObj.senderName} (${receiptDetailObj.bankName}, Ref: ${receiptDetailObj.reference})`,
      },
    });
  }

  // Broadcast live event to update business owner screen in real-time
  try {
    broadcastLiveEvent("RECEIPT_SUBMITTED", {
      quoteId: quote.id,
      invoiceId: invoice?.id,
      businessId: quote.businessId,
      totalFormatted,
      senderName: receiptDetailObj.senderName,
      bankName: receiptDetailObj.bankName,
    });
  } catch {
    // Non-fatal
  }

  void sendPushNotificationToBusiness(quote.businessId, {
    title: `Transfer Proof Uploaded: ${receiptDetailObj.senderName}`,
    body: `${totalFormatted} via ${receiptDetailObj.bankName}`,
    url: invoice ? `/invoices/${invoice.id}` : `/quotes/${quote.id}`,
    tag: `receipt-${quote.id}`,
  });

  return NextResponse.json({
    ok: true,
    message: "Receipt received successfully. The business owner has been notified to verify and confirm your payment.",
    receipt: receiptDetailObj,
  });
}
