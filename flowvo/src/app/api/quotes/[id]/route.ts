import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isSameOrigin } from "@/lib/security";
import { computeQuoteTotals } from "@/lib/quote-pricing";
import { formatAmount, SUPPORTED_CURRENCIES } from "@/lib/currency";

const lineItemSchema = z.object({
  id: z.string().optional(),
  description: z.string().trim().min(1, "Description is required").max(500),
  quantity: z.number().min(0.01, "Quantity must be greater than zero"),
  unitPricePence: z.number().int().min(0, "Unit price must be non-negative"),
  lineTotalPence: z.number().int().min(0).optional(),
});

const updateQuoteSchema = z.object({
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
  billingMode: z.enum(["ON_ACCEPT", "ON_COMPLETE", "SPLIT"]).optional(),
  depositPercent: z.number().int().min(1, "Deposit percentage must be between 1% and 99%").max(99, "Deposit percentage must be between 1% and 99%").optional().nullable(),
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

  const existing = await prisma.quote.findFirst({
    where: { id, businessId: session.user.businessId },
  });

  if (!existing) {
    return NextResponse.json({ error: "Quote not found" }, { status: 404 });
  }

  if (existing.status !== "DRAFT") {
    return NextResponse.json(
      { error: "Only draft quotes can be edited. Once sent or accepted, create a new quote for revised terms." },
      { status: 409 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = updateQuoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", fields: parsed.error.flatten().fieldErrors },
      { status: 422 }
    );
  }

  const {
    currency: inputCurrency,
    lineItems,
    discountPence,
    taxRateBps,
    deliveryFeePence,
    notes,
    billingMode,
    depositPercent: inputDepositPercent,
  } = parsed.data;

  const nextBillingMode = billingMode || existing.billingMode;
  let nextDepositPercent = nextBillingMode === "ON_ACCEPT" ? 100 : 0;
  if (nextBillingMode === "SPLIT") {
    const candidatePct =
      inputDepositPercent ??
      (existing.billingMode === "SPLIT" ? existing.depositPercent : null);
    if (
      typeof candidatePct !== "number" ||
      !Number.isInteger(candidatePct) ||
      candidatePct < 1 ||
      candidatePct > 99
    ) {
      return NextResponse.json(
        { error: "Please set a deposit percentage between 1% and 99% for split payments." },
        { status: 422 }
      );
    }
    nextDepositPercent = candidatePct;
  }

  const quoteCurrency = (inputCurrency || existing.currency || "NGN").toUpperCase();
  const pricing = computeQuoteTotals({
    lineItems,
    discountPence,
    taxRateBps,
    deliveryFeePence,
  });

  const updated = await prisma.quote.update({
    where: { id: existing.id },
    data: {
      currency: quoteCurrency,
      lineItems: JSON.stringify(pricing.lineItems),
      subtotal: pricing.subtotal,
      discountPence: pricing.discountPence,
      taxRateBps: pricing.taxRateBps,
      taxPence: pricing.taxPence,
      deliveryFeePence: pricing.deliveryFeePence,
      total: pricing.total,
      notes: notes !== undefined ? notes : existing.notes,
      billingMode: nextBillingMode,
      depositPercent: nextDepositPercent,
    },
  });

  await prisma.activityLog.create({
    data: {
      businessId: session.user.businessId,
      leadId: existing.leadId,
      quoteId: existing.id,
      entityType: "quote",
      entityId: existing.id,
      eventType: "quote.updated",
      status: "SUCCESS",
      detail: `Draft quote updated (${formatAmount(pricing.total, quoteCurrency)})`,
    },
  });

  return NextResponse.json({ ok: true, quote: updated });
}

