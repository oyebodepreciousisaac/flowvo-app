import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isSameOrigin } from "@/lib/security";
import { formatAmount, SUPPORTED_CURRENCIES } from "@/lib/currency";
import { computeQuoteTotals } from "@/lib/quote-pricing";

const lineItemSchema = z.object({
  id: z.string().optional(),
  description: z.string().min(1, "Description is required").max(500, "Description must be 500 characters or less"),
  quantity: z.number().min(0.01, "Quantity must be greater than zero"),
  unitPricePence: z.number().int().min(0, "Unit price must be non-negative"),
  lineTotalPence: z.number().int().min(0, "Line total must be non-negative").optional(),
});

const createQuoteSchema = z.object({
  leadId: z.string().min(1, "Lead ID is required"),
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

  const result = createQuoteSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { error: "Validation failed", fields: result.error.flatten().fieldErrors },
      { status: 422 }
    );
  }

  const {
    leadId,
    lineItems,
    currency: inputCurrency,
    discountPence,
    taxRateBps,
    deliveryFeePence,
    notes,
    billingMode: inputBillingMode,
    depositPercent: inputDepositPercent,
  } = result.data;

  // Validate lead belongs to user's business
  const [lead, business] = await Promise.all([
    prisma.lead.findFirst({
      where: {
        id: leadId,
        businessId: session.user.businessId,
      },
    }),
    prisma.business.findUnique({
      where: { id: session.user.businessId },
      select: { currency: true, defaultBillingMode: true, defaultDepositPercent: true },
    }),
  ]);

  if (!lead) {
    return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  }

  const quoteCurrency = (inputCurrency || business?.currency || "NGN").toUpperCase();
  const billingMode = inputBillingMode || business?.defaultBillingMode || "ON_COMPLETE";

  let resolvedDepositPercent = billingMode === "ON_ACCEPT" ? 100 : 0;
  if (billingMode === "SPLIT") {
    const candidatePct =
      inputDepositPercent ??
      (business?.defaultBillingMode === "SPLIT" ? business.defaultDepositPercent : null);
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
    resolvedDepositPercent = candidatePct;
  }

  const pricing = computeQuoteTotals({
    lineItems,
    discountPence,
    taxRateBps,
    deliveryFeePence,
  });

  // Generate unique quoteToken (256 bits of entropy = 64 random hex characters)
  const quoteToken = crypto.randomBytes(32).toString("hex");

  // Create Quote
  const quote = await prisma.quote.create({
    data: {
      leadId: lead.id,
      businessId: session.user.businessId,
      quoteToken,
      currency: quoteCurrency,
      lineItems: JSON.stringify(pricing.lineItems),
      subtotal: pricing.subtotal,
      discountPence: pricing.discountPence,
      taxRateBps: pricing.taxRateBps,
      taxPence: pricing.taxPence,
      deliveryFeePence: pricing.deliveryFeePence,
      total: pricing.total,
      notes: notes || null,
      billingMode,
      depositPercent: resolvedDepositPercent,
      status: "DRAFT",
    },
  });

  // If lead is NEW, move to CONTACTED
  if (lead.status === "NEW") {
    await prisma.lead.update({
      where: { id: lead.id },
      data: { status: "CONTACTED" },
    });
  }

  // Log activity
  await prisma.activityLog.create({
    data: {
      businessId: session.user.businessId,
      leadId: lead.id,
      quoteId: quote.id,
      entityType: "quote",
      entityId: quote.id,
      eventType: "quote.created",
      status: "SUCCESS",
      detail: `Quote draft created for ${formatAmount(pricing.total, quoteCurrency)}`,
    },
  });

  return NextResponse.json({ ok: true, quoteId: quote.id, quoteToken }, { status: 201 });
}
