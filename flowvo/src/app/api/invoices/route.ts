import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isSameOrigin } from "@/lib/security";
import { computeQuoteTotals } from "@/lib/quote-pricing";
import { getNextInvoiceNumber, generateInvoiceToken } from "@/lib/invoice";
import { formatAmount, SUPPORTED_CURRENCIES } from "@/lib/currency";

const lineItemSchema = z.object({
  id: z.string().optional(),
  description: z.string().trim().min(1, "Description is required").max(500),
  quantity: z.number().min(0.01, "Quantity must be greater than zero"),
  unitPricePence: z.number().int().min(0, "Unit price must be non-negative"),
  lineTotalPence: z.number().int().min(0).optional(),
});

const createInvoiceSchema = z.object({
  leadId: z.string().optional().nullable(),
  customerName: z.string().trim().min(2, "Customer name is required").max(120),
  customerEmail: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine(
      (val) => val === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
      "Please enter a valid customer email address"
    ),
  currency: z
    .string()
    .max(6)
    .optional()
    .refine((val) => !val || Boolean(SUPPORTED_CURRENCIES[val.toUpperCase()]), "Unsupported currency"),
  lineItems: z.array(lineItemSchema).min(1, "At least one line item is required"),
  discountPence: z.number().int().min(0).optional().default(0),
  taxRateBps: z.number().int().min(0).max(10000).optional().default(0),
  deliveryFeePence: z.number().int().min(0).optional().default(0),
  notes: z.string().trim().max(1500).optional().nullable(),
  dueDays: z.number().int().min(0).max(365).optional().default(14),
});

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

  const parsed = createInvoiceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", fields: parsed.error.flatten().fieldErrors },
      { status: 422 }
    );
  }

  const {
    leadId,
    customerName,
    customerEmail,
    currency: inputCurrency,
    lineItems,
    discountPence,
    taxRateBps,
    deliveryFeePence,
    notes,
    dueDays,
  } = parsed.data;

  // Verify lead ownership if linked
  if (leadId) {
    const lead = await prisma.lead.findFirst({
      where: { id: leadId, businessId: session.user.businessId },
      select: { id: true },
    });
    if (!lead) {
      return NextResponse.json({ error: "Linked customer request not found" }, { status: 404 });
    }
  }

  const business = await prisma.business.findUnique({
    where: { id: session.user.businessId },
    select: { currency: true },
  });

  const invoiceCurrency = (inputCurrency || business?.currency || "NGN").toUpperCase();
  const pricing = computeQuoteTotals({
    lineItems,
    discountPence,
    taxRateBps,
    deliveryFeePence,
  });

  if (pricing.total <= 0) {
    return NextResponse.json(
      { error: "Invoice total must be greater than zero." },
      { status: 422 }
    );
  }

  const dueDate = new Date(Date.now() + dueDays * 24 * 60 * 60 * 1000);

  const invoice = await prisma.$transaction(async (tx) => {
    const invoiceNumber = await getNextInvoiceNumber(session.user.businessId, tx);

    const createdInvoice = await tx.invoice.create({
      data: {
        businessId: session.user.businessId,
        leadId: leadId || null,
        customerName,
        customerEmail: customerEmail.toLowerCase(),
        invoiceNumber,
        invoiceToken: generateInvoiceToken(),
        lineItems: JSON.stringify(pricing.lineItems),
        subtotal: pricing.subtotal,
        discountPence: pricing.discountPence,
        taxRateBps: pricing.taxRateBps,
        taxPence: pricing.taxPence,
        deliveryFeePence: pricing.deliveryFeePence,
        total: pricing.total,
        currency: invoiceCurrency,
        notes: notes || null,
        status: "DRAFT",
        dueDate,
      },
    });

    await tx.activityLog.create({
      data: {
        businessId: session.user.businessId,
        leadId: leadId || null,
        invoiceId: createdInvoice.id,
        entityType: "invoice",
        entityId: createdInvoice.id,
        eventType: "invoice.drafted",
        status: "SUCCESS",
        detail: `Direct invoice ${invoiceNumber} drafted for ${formatAmount(pricing.total, invoiceCurrency)}`,
      },
    });

    return createdInvoice;
  });

  return NextResponse.json({ ok: true, invoiceId: invoice.id, invoice }, { status: 201 });
}

