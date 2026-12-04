import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatAmount } from "@/lib/currency";
import { getNextInvoiceNumber } from "@/lib/invoice";
import { generateInvoicePaymentLink } from "@/lib/invoice-payment";
import { parseBusinessBankDetails } from "@/lib/bank-details";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: tokenOrId } = await context.params;
  const origin = request.nextUrl.origin || process.env.NEXTAUTH_URL || "http://localhost:3000";

  // 1. Try finding by quoteToken (public customer accept)
  let quote = await prisma.quote.findUnique({
    where: { quoteToken: tokenOrId },
    include: {
      lead: true,
      business: true,
      jobs: true,
      invoices: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  // 2. If not found by token, try finding by quote ID (requires owner session)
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
        jobs: true,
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

  const quoteCurrency = (quote.currency || quote.business.currency || "NGN").toUpperCase();

  // Helper to parse bank details from business safely
  function getEffectiveBankDetails() {
    if (!quote?.business) {
      return {
        bankName: "Official Settlement Bank",
        bankAccountNumber: "",
        bankAccountName: "",
        paymentNotes: "",
        businessPhone: null,
        businessName: "",
      };
    }

    const bankDetails = parseBusinessBankDetails(quote.business);
    return {
      bankName: bankDetails.bankName || "Official Settlement Bank",
      bankAccountNumber: bankDetails.accountNumber || "",
      bankAccountName: bankDetails.accountName || quote.business.name,
      paymentNotes: bankDetails.notes || "",
      businessPhone: quote.business.notificationPhone || quote.business.phone || null,
      businessName: quote.business.name || "",
    };
  }

  // If already accepted, return existing job/invoice and payment link info (if upfront billing or invoice exists)
  if (quote.status === "ACCEPTED") {
    const invoice = quote.invoices[0] || null;
    if (invoice && !invoice.paymentLinkUrl) {
      const linkRes = await generateInvoicePaymentLink({
        invoice,
        business: quote.business,
        origin,
        callbackPath: `/q/${quote.quoteToken}?paid=true`,
      });
      if (linkRes.paymentLinkUrl) {
        invoice.paymentLinkUrl = linkRes.paymentLinkUrl;
      }
    }

    const bank = getEffectiveBankDetails();

    return NextResponse.json({
      ok: true,
      message: "Quote is already accepted",
      quote,
      invoice,
      billingMode: quote.billingMode || "ON_COMPLETE",
      payment: invoice
        ? {
            invoiceId: invoice.id,
            invoiceNumber: invoice.invoiceNumber,
            invoiceStatus: invoice.status || "SENT",
            paymentLinkUrl: invoice.paymentLinkUrl || null,
            paymentReference: invoice.paymentReference || null,
            total: quote.total,
            currency: quoteCurrency,
            totalFormatted: formatAmount(quote.total, quoteCurrency),
            ...bank,
          }
        : null,
    });
  }

  // Update Quote status
  const updatedQuote = await prisma.quote.update({
    where: { id: quote.id },
    data: {
      status: "ACCEPTED",
      acceptedAt: quote.acceptedAt || new Date(),
    },
  });

  // Update Lead to WON
  await prisma.lead.update({
    where: { id: quote.leadId },
    data: { status: "WON" },
  });

  // Create Job if not already created
  let job = quote.jobs[0];
  if (!job) {
    job = await prisma.job.create({
      data: {
        quoteId: quote.id,
        leadId: quote.leadId,
        businessId: quote.businessId,
        customerName: quote.lead.customerName,
        customerEmail: quote.lead.email,
        customerPhone: quote.lead.phone,
        description: quote.lead.serviceType,
        lineItems: quote.lineItems,
        amount: quote.total,
        currency: quoteCurrency,
        status: "SCHEDULED",
      },
    });

    await prisma.activityLog.create({
      data: {
        businessId: quote.businessId,
        leadId: quote.leadId,
        quoteId: quote.id,
        jobId: job.id,
        entityType: "job",
        entityId: job.id,
        eventType: "job.created",
        status: "SUCCESS",
        detail: `Job auto-created from accepted quote (${formatAmount(quote.total, quoteCurrency)})`,
      },
    });
  }

  // Only create an invoice immediately when the quote uses ON_ACCEPT billing.
  // For ON_COMPLETE quotes, the invoice is auto-drafted when the job/order is completed.
  const billingMode = quote.billingMode || "ON_COMPLETE";
  let invoice = quote.invoices[0] || null;
  if (billingMode === "ON_ACCEPT" && !invoice) {
    const invoiceNumber = await getNextInvoiceNumber(quote.businessId);
    const dueDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

    invoice = await prisma.invoice.create({
      data: {
        quoteId: quote.id,
        jobId: job.id,
        leadId: quote.leadId,
        businessId: quote.businessId,
        customerName: quote.lead.customerName,
        customerEmail: quote.lead.email,
        invoiceNumber,
        lineItems: quote.lineItems,
        subtotal: quote.subtotal,
        discountPence: quote.discountPence || 0,
        taxRateBps: quote.taxRateBps || 0,
        taxPence: quote.taxPence || 0,
        deliveryFeePence: quote.deliveryFeePence || 0,
        total: quote.total,
        currency: quoteCurrency,
        notes: quote.notes || null,
        status: "SENT",
        dueDate,
      },
      include: { business: true },
    });

    await prisma.activityLog.create({
      data: {
        businessId: quote.businessId,
        leadId: quote.leadId,
        quoteId: quote.id,
        jobId: job.id,
        invoiceId: invoice.id,
        entityType: "invoice",
        entityId: invoice.id,
        eventType: "invoice.drafted",
        status: "SUCCESS",
        detail: `Invoice ${invoiceNumber} automatically created for accepted quote (${formatAmount(quote.total, quoteCurrency)})`,
      },
    });
  }

  // Generate online payment link (Paystack / Stripe) if an invoice was created
  if (invoice && !invoice.paymentLinkUrl) {
    const paymentLinkRes = await generateInvoicePaymentLink({
      invoice,
      business: quote.business,
      origin,
      callbackPath: `/q/${quote.quoteToken}?paid=true`,
    });
    if (paymentLinkRes.paymentLinkUrl) {
      invoice.paymentLinkUrl = paymentLinkRes.paymentLinkUrl;
      invoice.paymentReference = paymentLinkRes.paymentReference;
    }
  }

  // Log quote.accepted activity
  await prisma.activityLog.create({
    data: {
      businessId: quote.businessId,
      leadId: quote.leadId,
      quoteId: quote.id,
      entityType: "quote",
      entityId: quote.id,
      eventType: "quote.accepted",
      status: "SUCCESS",
      detail: `Quote accepted for ${formatAmount(quote.total, quoteCurrency)}`,
    },
  });

  const bank = getEffectiveBankDetails();

  return NextResponse.json({
    ok: true,
    quote: updatedQuote,
    job,
    invoice,
    billingMode,
    payment: invoice
      ? {
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          invoiceStatus: invoice.status,
          paymentLinkUrl: invoice.paymentLinkUrl || null,
          paymentReference: invoice.paymentReference || null,
          total: quote.total,
          currency: quoteCurrency,
          totalFormatted: formatAmount(quote.total, quoteCurrency),
          ...bank,
        }
      : null,
  });
}

