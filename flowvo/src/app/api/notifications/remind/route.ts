import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getCanonicalOrigin, isSameOrigin } from "@/lib/security";
import { formatAmount } from "@/lib/currency";
import { getPublicInvoicePath, hasUsableEmail } from "@/lib/invoice";
import { sendEmail } from "@/lib/email";
import { parseBusinessBankDetails } from "@/lib/bank-details";
import { invoiceEmailHtml, invoiceEmailText } from "@/lib/email-templates/invoice-email";
import type { LineItem } from "@/lib/email-templates/quote-email";
import { quoteFollowUpHtml, quoteFollowUpText } from "@/lib/email-templates/quote-followup";
import { buildInvoicePaymentReminderWhatsAppUrl, buildQuoteWhatsAppUrl } from "@/lib/whatsapp";

const remindSchema = z.object({
  type: z.enum(["invoice", "quote"]),
  targetId: z.string().min(1),
  channel: z.enum(["email", "whatsapp"]),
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

  const parsed = remindSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid reminder request" }, { status: 422 });
  }

  const { type, targetId, channel } = parsed.data;
  const businessId = session.user.businessId;
  const origin = getCanonicalOrigin(request.nextUrl.origin);

  if (type === "invoice") {
    const invoice = await prisma.invoice.findFirst({
      where: { id: targetId, businessId },
      include: { business: true, lead: true },
    });

    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }
    if (invoice.status === "PAID") {
      return NextResponse.json({ error: "Invoice is already paid" }, { status: 400 });
    }

    const currency = (invoice.currency || invoice.business.currency || "NGN").toUpperCase();
    const formattedTotal = formatAmount(invoice.total, currency);
    const dueDateFormatted = new Date(invoice.dueDate).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    const viewInvoiceUrl = `${origin}${getPublicInvoicePath(invoice)}`;

    if (channel === "whatsapp") {
      const phone = invoice.lead?.phone;
      if (!phone) {
        return NextResponse.json(
          { error: "No customer phone number on file for WhatsApp. Try Email reminder instead." },
          { status: 400 }
        );
      }

      const whatsappUrl = buildInvoicePaymentReminderWhatsAppUrl({
        customerPhone: phone,
        customerName: invoice.customerName,
        businessName: invoice.business.name,
        invoiceNumber: invoice.invoiceNumber,
        invoiceTotalFormatted: formattedTotal,
        dueDateFormatted,
        invoiceUrl: viewInvoiceUrl,
        isOverdue: invoice.status === "OVERDUE",
      });

      await prisma.activityLog.create({
        data: {
          businessId,
          leadId: invoice.leadId,
          quoteId: invoice.quoteId,
          jobId: invoice.jobId,
          invoiceId: invoice.id,
          entityType: "invoice",
          entityId: invoice.id,
          eventType: "invoice.reminder_sent",
          status: "SUCCESS",
          notificationRead: true,
          detail: `WhatsApp payment reminder prepared for ${invoice.invoiceNumber} (${invoice.customerName})`,
        },
      });

      return NextResponse.json({ ok: true, channel: "whatsapp", whatsappUrl });
    }

    if (!hasUsableEmail(invoice.customerEmail)) {
      return NextResponse.json(
        { error: "This customer has no email address on file. Use WhatsApp reminder instead." },
        { status: 400 }
      );
    }

    let lineItems: LineItem[] = [];
    try {
      lineItems = JSON.parse(invoice.lineItems);
    } catch {
      lineItems = [];
    }
    const bankDetails = parseBusinessBankDetails(invoice.business);

    const emailRes = await sendEmail({
      to: invoice.customerEmail,
      replyTo: invoice.business.email,
      fromName: invoice.business.name,
      subject: `Friendly reminder: Invoice ${invoice.invoiceNumber} from ${invoice.business.name} (${formattedTotal})`,
      html: invoiceEmailHtml({
        invoiceNumber: invoice.invoiceNumber,
        customerName: invoice.customerName,
        businessName: invoice.business.name,
        lineItems,
        subtotalPence: invoice.subtotal,
        discountPence: invoice.discountPence,
        taxRateBps: invoice.taxRateBps,
        taxPence: invoice.taxPence,
        deliveryFeePence: invoice.deliveryFeePence,
        notes: invoice.notes,
        totalPence: invoice.total,
        dueDate: invoice.dueDate,
        paymentDetails: bankDetails.formattedDisplay || null,
        currency,
        paymentLinkUrl: invoice.paymentLinkUrl,
        viewInvoiceUrl,
      }),
      text: invoiceEmailText({
        invoiceNumber: invoice.invoiceNumber,
        customerName: invoice.customerName,
        businessName: invoice.business.name,
        lineItems,
        subtotalPence: invoice.subtotal,
        discountPence: invoice.discountPence,
        taxRateBps: invoice.taxRateBps,
        taxPence: invoice.taxPence,
        deliveryFeePence: invoice.deliveryFeePence,
        notes: invoice.notes,
        totalPence: invoice.total,
        dueDate: invoice.dueDate,
        paymentDetails: bankDetails.formattedDisplay || null,
        currency,
        paymentLinkUrl: invoice.paymentLinkUrl,
        viewInvoiceUrl,
      }),
    });

    if (!emailRes.success) {
      return NextResponse.json(
        { error: "Failed to send reminder email. Please check email settings." },
        { status: 500 }
      );
    }

    await prisma.activityLog.create({
      data: {
        businessId,
        leadId: invoice.leadId,
        quoteId: invoice.quoteId,
        jobId: invoice.jobId,
        invoiceId: invoice.id,
        entityType: "invoice",
        entityId: invoice.id,
        eventType: "invoice.reminder_sent",
        status: "SUCCESS",
        notificationRead: true,
        detail: `Payment reminder emailed to ${invoice.customerName} (${invoice.invoiceNumber})`,
      },
    });

    return NextResponse.json({ ok: true, channel: "email" });
  }

  // Quote follow-up reminder
  const quote = await prisma.quote.findFirst({
    where: { id: targetId, businessId },
    include: { lead: true, business: true },
  });

  if (!quote) {
    return NextResponse.json({ error: "Quote not found" }, { status: 404 });
  }

  if (quote.status !== "SENT") {
    return NextResponse.json(
      { error: "Only sent quotes awaiting reply can receive a follow-up reminder." },
      { status: 409 }
    );
  }

  const currency = (quote.currency || quote.business.currency || "NGN").toUpperCase();
  const formattedTotal = formatAmount(quote.total, currency);
  const acceptUrl = `${origin}/q/${quote.quoteToken}`;

  if (channel === "whatsapp") {
    if (!quote.lead.phone) {
      return NextResponse.json(
        { error: "No phone number on file for WhatsApp. Try Email reminder instead." },
        { status: 400 }
      );
    }
    const whatsappUrl = buildQuoteWhatsAppUrl({
      customerPhone: quote.lead.phone,
      customerName: quote.lead.customerName,
      businessName: quote.business.name,
      quoteTotalFormatted: formattedTotal,
      quoteUrl: acceptUrl,
    });

    await prisma.activityLog.create({
      data: {
        businessId,
        leadId: quote.leadId,
        quoteId: quote.id,
        entityType: "quote",
        entityId: quote.id,
        eventType: "quote.followup_sent",
        status: "SUCCESS",
        notificationRead: true,
        detail: `WhatsApp quote follow-up prepared for ${quote.lead.customerName}`,
      },
    });

    return NextResponse.json({ ok: true, channel: "whatsapp", whatsappUrl });
  }

  if (!hasUsableEmail(quote.lead.email)) {
    return NextResponse.json(
      { error: "This customer has no email address on file. Use WhatsApp follow-up instead." },
      { status: 400 }
    );
  }

  const emailRes = await sendEmail({
    to: quote.lead.email,
    replyTo: quote.business.email,
    fromName: quote.business.name,
    subject: `Following up on your quote from ${quote.business.name}`,
    html: quoteFollowUpHtml({
      customerName: quote.lead.customerName,
      businessName: quote.business.name,
      serviceType: quote.lead.serviceType,
      totalPence: quote.total,
      acceptUrl,
    }),
    text: quoteFollowUpText({
      customerName: quote.lead.customerName,
      businessName: quote.business.name,
      serviceType: quote.lead.serviceType,
      totalPence: quote.total,
      acceptUrl,
    }),
  });

  if (!emailRes.success) {
    return NextResponse.json(
      { error: "Failed to send quote follow-up email. Please check email settings." },
      { status: 500 }
    );
  }

  await prisma.quote.update({
    where: { id: quote.id },
    data: { followUpSentAt: quote.followUpSentAt || new Date() },
  });

  await prisma.activityLog.create({
    data: {
      businessId,
      leadId: quote.leadId,
      quoteId: quote.id,
      entityType: "quote",
      entityId: quote.id,
      eventType: "quote.followup_sent",
      status: "SUCCESS",
      notificationRead: true,
      detail: `Quote reminder emailed to ${quote.lead.customerName}`,
    },
  });

  return NextResponse.json({ ok: true, channel: "email" });
}
