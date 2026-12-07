import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatAmount } from "@/lib/currency";
import { generateInvoiceToken, getNextInvoiceNumber } from "@/lib/invoice";
import { generateInvoicePaymentLink } from "@/lib/invoice-payment";
import { parseBusinessBankDetails } from "@/lib/bank-details";
import { computeDepositSplit } from "@/lib/quote-pricing";
import { sendPushNotificationToBusiness } from "@/lib/web-push";
import { sendEmail } from "@/lib/email";
import { escapeHtml, getCanonicalOrigin, getClientIp, isSameOrigin, rateLimit } from "@/lib/security";

const QUOTE_ACTION_LIMIT = 20;
const QUOTE_ACTION_WINDOW_MS = 15 * 60 * 1000;

function projectPublicInvoice(invoice: {
  id: string;
  invoiceNumber: string;
  invoiceToken: string | null;
  status: string;
  paymentPhase: string;
  subtotal: number;
  discountPence: number;
  taxRateBps: number;
  taxPence: number;
  deliveryFeePence: number;
  total: number;
  currency: string;
  paymentLinkUrl: string | null;
}) {
  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    invoiceToken: invoice.invoiceToken,
    status: invoice.status,
    paymentPhase: invoice.paymentPhase,
    subtotal: invoice.subtotal,
    discountPence: invoice.discountPence,
    taxRateBps: invoice.taxRateBps,
    taxPence: invoice.taxPence,
    deliveryFeePence: invoice.deliveryFeePence,
    total: invoice.total,
    currency: invoice.currency,
    paymentLinkUrl: invoice.paymentLinkUrl,
  };
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: tokenOrId } = await context.params;
  const origin = getCanonicalOrigin(request.nextUrl.origin);
  const ip = getClientIp(request);

  const { allowed, retryAfterMs } = rateLimit(
    `quote-accept:${ip}:${tokenOrId}`,
    QUOTE_ACTION_LIMIT,
    QUOTE_ACTION_WINDOW_MS
  );
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many attempts. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    );
  }

  // 1. Try finding by quoteToken (public customer accept)
  let quote = await prisma.quote.findUnique({
    where: { quoteToken: tokenOrId },
    include: {
      lead: true,
      business: true,
      jobs: true,
      invoices: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  // 2. If not found by token, try finding by quote ID (requires owner session + CSRF)
  if (!quote) {
    if (!isSameOrigin(request)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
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
          orderBy: { createdAt: "asc" },
        },
      },
    });
  }

  if (!quote) {
    return NextResponse.json({ error: "Quote not found" }, { status: 404 });
  }

  if (quote.status === "DECLINED" || quote.status === "DRAFT") {
    return NextResponse.json(
      {
        error:
          quote.status === "DECLINED"
            ? "This quote was already declined and cannot be accepted."
            : "This quote is still a draft and has not been sent yet.",
      },
      { status: 409 }
    );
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

  // If already accepted, return existing job/invoice and payment link info (if upfront or split deposit)
  if (quote.status === "ACCEPTED") {
    const invoice =
      quote.invoices.find((inv) => inv.paymentPhase === "DEPOSIT" || inv.paymentPhase === "FULL") ||
      quote.invoices[0] ||
      null;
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

    const safeQuoteSummary = {
      id: quote.id,
      status: quote.status,
      total: quote.total,
      currency: quoteCurrency,
      billingMode: quote.billingMode || "ON_COMPLETE",
      depositPercent: quote.depositPercent,
      acceptedAt: quote.acceptedAt,
    };

    return NextResponse.json({
      ok: true,
      message: "Quote is already accepted",
      quote: safeQuoteSummary,
      invoice: invoice ? projectPublicInvoice(invoice) : null,
      billingMode: quote.billingMode || "ON_COMPLETE",
      depositPercent: quote.depositPercent,
      payment: invoice
        ? {
          invoiceId: invoice.id,
          invoiceToken: invoice.invoiceToken || null,
          invoiceNumber: invoice.invoiceNumber,
          invoiceStatus: invoice.status || "SENT",
          paymentPhase: invoice.paymentPhase || "FULL",
          paymentLinkUrl: invoice.paymentLinkUrl || null,
          paymentReference: invoice.paymentReference || null,
          total: invoice.total,
          currency: quoteCurrency,
          totalFormatted: formatAmount(invoice.total, quoteCurrency),
          ...bank,
        }
        : null,
    });
  }

  const billingMode = quote.billingMode || "ON_COMPLETE";

  // Atomically transition quote, update lead, create job, draft upfront invoice, and log activities
  const txResult = await prisma.$transaction(async (tx) => {
    const transition = await tx.quote.updateMany({
      where: { id: quote.id, status: "SENT" },
      data: {
        status: "ACCEPTED",
        acceptedAt: quote.acceptedAt || new Date(),
      },
    });

    if (transition.count === 0) {
      return { conflict: true as const };
    }

    const updatedQuote = await tx.quote.findUnique({
      where: { id: quote.id },
      select: {
        id: true,
        status: true,
        total: true,
        currency: true,
        billingMode: true,
        depositPercent: true,
        acceptedAt: true,
      },
    });

    await tx.lead.update({
      where: { id: quote.leadId },
      data: { status: "WON" },
    });

    let job = quote.jobs[0];
    if (!job) {
      job = await tx.job.create({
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

      await tx.activityLog.create({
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

    // Create an immediate invoice when billingMode is ON_ACCEPT (100%) or SPLIT (custom deposit %).
    // For ON_COMPLETE quotes, the invoice is auto-drafted when work is finished.
    let invoice =
      quote.invoices.find((inv) => inv.paymentPhase === "DEPOSIT" || inv.paymentPhase === "FULL") ||
      null;

    if ((billingMode === "ON_ACCEPT" || billingMode === "SPLIT") && !invoice) {
      const invoiceNumber = await getNextInvoiceNumber(quote.businessId, tx);
      const dueDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
      const isSplit = billingMode === "SPLIT";
      const split = isSplit ? computeDepositSplit(quote.total, quote.depositPercent || 50) : null;

      const invoiceTotal = split ? split.depositAmount : quote.total;
      const invoiceLineItems = split
        ? JSON.stringify([
            {
              id: "deposit-1",
              description: `Upfront Deposit (${split.depositPercent}% of ${formatAmount(quote.total, quoteCurrency)}) — ${quote.lead.serviceType}`,
              quantity: 1,
              unitPricePence: split.depositAmount,
              lineTotalPence: split.depositAmount,
            },
          ])
        : quote.lineItems;

      const splitNote = split
        ? `Split payment schedule: ${split.depositPercent}% upfront deposit (${formatAmount(split.depositAmount, quoteCurrency)}), remaining ${split.balancePercent}% balance (${formatAmount(split.balanceAmount, quoteCurrency)}) due when work is finished.`
        : null;
      const combinedNotes = [splitNote, quote.notes].filter(Boolean).join("\n\n") || null;

      invoice = await tx.invoice.create({
        data: {
          quoteId: quote.id,
          jobId: job.id,
          leadId: quote.leadId,
          businessId: quote.businessId,
          customerName: quote.lead.customerName,
          customerEmail: quote.lead.email,
          invoiceNumber,
          invoiceToken: generateInvoiceToken(),
          lineItems: invoiceLineItems,
          subtotal: split ? split.depositAmount : quote.subtotal,
          discountPence: split ? 0 : quote.discountPence || 0,
          taxRateBps: split ? 0 : quote.taxRateBps || 0,
          taxPence: split ? 0 : quote.taxPence || 0,
          deliveryFeePence: split ? 0 : quote.deliveryFeePence || 0,
          total: invoiceTotal,
          currency: quoteCurrency,
          paymentPhase: isSplit ? "DEPOSIT" : "FULL",
          notes: combinedNotes,
          status: "SENT",
          dueDate,
        },
        include: { business: true },
      });

      await tx.activityLog.create({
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
          detail: split
            ? `Deposit invoice ${invoiceNumber} (${split.depositPercent}%) created on quote acceptance (${formatAmount(invoiceTotal, quoteCurrency)})`
            : `Invoice ${invoiceNumber} automatically created for accepted quote (${formatAmount(invoiceTotal, quoteCurrency)})`,
        },
      });
    }

    await tx.activityLog.create({
      data: {
        businessId: quote.businessId,
        leadId: quote.leadId,
        quoteId: quote.id,
        entityType: "quote",
        entityId: quote.id,
        eventType: "quote.accepted",
        status: "SUCCESS",
        detail: `${quote.lead.customerName} accepted your quote (${formatAmount(quote.total, quoteCurrency)})`,
      },
    });

    return { conflict: false as const, updatedQuote, job, invoice };
  }, { maxWait: 5000, timeout: 15000 });

  if (txResult.conflict) {
    return NextResponse.json(
      { error: "Quote status changed while processing. Please refresh the page." },
      { status: 409 }
    );
  }

  const { updatedQuote, job, invoice } = txResult;

  // Generate online payment link (Paystack / Stripe) outside the DB transaction so external I/O never holds locks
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

  void sendPushNotificationToBusiness(quote.businessId, {
    title: `Quote Accepted: ${quote.lead.customerName}`,
    body: `${quote.lead.serviceType} · ${formatAmount(quote.total, quoteCurrency)}`,
    url: `/quotes/${quote.id}`,
    tag: `quote-accept-${quote.id}`,
  });

  const safeCustomerName = escapeHtml(quote.lead.customerName);
  const safeServiceType = escapeHtml(quote.lead.serviceType);

  void sendEmail({
    to: quote.business.email,
    fromName: "Settlevo",
    subject: `Quote accepted by ${quote.lead.customerName} (${formatAmount(quote.total, quoteCurrency)})`,
    html: `<p>Great news! <strong>${safeCustomerName}</strong> accepted your quote for <strong>${safeServiceType}</strong> (${escapeHtml(formatAmount(quote.total, quoteCurrency))}).</p><p><a href="${origin}/quotes/${quote.id}">View quote in Settlevo</a></p>`,
    text: `${quote.lead.customerName} accepted your quote for ${quote.lead.serviceType} (${formatAmount(quote.total, quoteCurrency)}). View in Settlevo: ${origin}/quotes/${quote.id}`,
  }).catch(() => { });

  const bank = getEffectiveBankDetails();

  return NextResponse.json({
    ok: true,
    quote: updatedQuote,
    job: job ? { id: job.id, status: job.status } : null,
    invoice: invoice ? projectPublicInvoice(invoice) : null,
    billingMode,
    depositPercent: quote.depositPercent,
    payment: invoice
      ? {
        invoiceId: invoice.id,
        invoiceToken: invoice.invoiceToken || null,
        invoiceNumber: invoice.invoiceNumber,
        invoiceStatus: invoice.status,
        paymentPhase: invoice.paymentPhase || "FULL",
        paymentLinkUrl: invoice.paymentLinkUrl || null,
        paymentReference: invoice.paymentReference || null,
        total: invoice.total,
        currency: quoteCurrency,
        totalFormatted: formatAmount(invoice.total, quoteCurrency),
        ...bank,
      }
      : null,
  });
}

