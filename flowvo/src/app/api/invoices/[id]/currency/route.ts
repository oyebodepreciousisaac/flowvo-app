import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isSameOrigin } from "@/lib/security";
import { convertCurrency, SUPPORTED_CURRENCIES } from "@/lib/currency";
import { computeQuoteTotals } from "@/lib/quote-pricing";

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
  const body = await request.json().catch(() => ({}));
  const targetCurrency = String(body.currency || "").toUpperCase();
  const convertAmount = body.convertAmount !== undefined ? Boolean(body.convertAmount) : true;

  if (!SUPPORTED_CURRENCIES[targetCurrency]) {
    return NextResponse.json(
      { error: `Invalid currency. Supported: ${Object.keys(SUPPORTED_CURRENCIES).join(", ")}` },
      { status: 400 }
    );
  }

  const invoice = await prisma.invoice.findFirst({
    where: { id, businessId: session.user.businessId },
    include: { business: true },
  });

  if (!invoice) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  if (invoice.status === "PAID") {
    return NextResponse.json(
      { error: "Paid invoices cannot change currency or amounts." },
      { status: 409 }
    );
  }

  const oldCurrency = (invoice.currency || "NGN").toUpperCase();
  if (oldCurrency === targetCurrency) {
    return NextResponse.json({ success: true, invoice });
  }

  let newTotal = invoice.total;
  let newSubtotal = invoice.subtotal;
  let newDiscount = invoice.discountPence;
  let newTax = invoice.taxPence;
  let newDelivery = invoice.deliveryFeePence;
  let newLineItems = invoice.lineItems;

  if (convertAmount) {
    newDiscount = convertCurrency(invoice.discountPence, oldCurrency, targetCurrency);
    newDelivery = convertCurrency(invoice.deliveryFeePence, oldCurrency, targetCurrency);

    let computedFromItems = false;
    try {
      const parsed = JSON.parse(invoice.lineItems);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const convertedItems = parsed.map(
          (item: {
            id?: string;
            description?: string;
            quantity?: number;
            unitPricePence?: number;
            [key: string]: unknown;
          }) => ({
            id: typeof item.id === "string" ? item.id : undefined,
            description: typeof item.description === "string" ? item.description : "Item",
            quantity: typeof item.quantity === "number" && item.quantity > 0 ? item.quantity : 1,
            unitPricePence: convertCurrency(item.unitPricePence || 0, oldCurrency, targetCurrency),
          })
        );
        const totals = computeQuoteTotals({
          lineItems: convertedItems,
          discountPence: newDiscount,
          taxRateBps: invoice.taxRateBps,
          deliveryFeePence: newDelivery,
        });
        newLineItems = JSON.stringify(totals.lineItems);
        newSubtotal = totals.subtotal;
        newDiscount = totals.discountPence;
        newTax = totals.taxPence;
        newDelivery = totals.deliveryFeePence;
        newTotal = totals.total;
        computedFromItems = true;
      }
    } catch {
      // Fallback below
    }

    if (!computedFromItems) {
      newSubtotal = convertCurrency(invoice.subtotal, oldCurrency, targetCurrency);
      newTax = convertCurrency(invoice.taxPence, oldCurrency, targetCurrency);
      newTotal = convertCurrency(invoice.total, oldCurrency, targetCurrency);
    }
  }

  const updatedInvoice = await prisma.invoice.update({
    where: { id: invoice.id },
    data: {
      currency: targetCurrency,
      total: newTotal,
      subtotal: newSubtotal,
      discountPence: newDiscount,
      taxPence: newTax,
      deliveryFeePence: newDelivery,
      lineItems: newLineItems,
      // Clear cached gateway payment link/reference so next dispatch generates one in the new currency
      paymentLinkUrl: null,
      paymentReference: null,
      gatewayPaymentId: null,
    },
  });

  await prisma.activityLog.create({
    data: {
      businessId: session.user.businessId,
      leadId: invoice.leadId,
      quoteId: invoice.quoteId,
      jobId: invoice.jobId,
      invoiceId: invoice.id,
      entityType: "invoice",
      entityId: invoice.id,
      eventType: "invoice.currency_updated",
      status: "SUCCESS",
      detail: `Currency updated from ${oldCurrency} to ${targetCurrency}${
        convertAmount ? " (amounts normalized at standard FX rate)" : ""
      }`,
    },
  });

  return NextResponse.json({ success: true, invoice: updatedInvoice });
}
