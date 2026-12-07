import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { quoteEmailHtml, quoteEmailText, LineItem } from "@/lib/email-templates/quote-email";
import { quoteFollowUpHtml, quoteFollowUpText } from "@/lib/email-templates/quote-followup";
import { getCanonicalOrigin, isSameOrigin } from "@/lib/security";
import { formatAmount } from "@/lib/currency";
import { hasUsableEmail } from "@/lib/invoice-format";

export async function POST(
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

  const quote = await prisma.quote.findFirst({
    where: {
      id,
      businessId: session.user.businessId,
    },
    include: {
      lead: true,
      business: true,
    },
  });

  if (!quote) {
    return NextResponse.json({ error: "Quote not found" }, { status: 404 });
  }

  if (quote.status === "ACCEPTED" || quote.status === "DECLINED") {
    return NextResponse.json(
      { error: `Cannot resend a quote that has already been ${quote.status.toLowerCase()}.` },
      { status: 409 }
    );
  }

  let channel: "email" | "whatsapp" = "email";
  let kind: "initial" | "followup" = "initial";
  try {
    const body = await request.json();
    if (body?.channel === "whatsapp") {
      channel = "whatsapp";
    }
    if (body?.kind === "followup") {
      kind = "followup";
    }
  } catch {
    // No body or not JSON, default to initial email
  }

  const isFollowUp = kind === "followup" && quote.status === "SENT";

  if (channel !== "whatsapp" && !hasUsableEmail(quote.lead.email)) {
    return NextResponse.json(
      { error: "This customer does not have an email address. Send via WhatsApp or copy the quote link instead." },
      { status: 400 }
    );
  }

  // Parse line items
  let lineItems: LineItem[] = [];
  try {
    lineItems = JSON.parse(quote.lineItems);
  } catch {
    lineItems = [];
  }

  // Build public accept URL
  const origin = getCanonicalOrigin(request.nextUrl.origin);
  const acceptUrl = `${origin}/q/${quote.quoteToken}`;
  const quoteCurrency = (quote.currency || quote.business.currency || "NGN").toUpperCase();

  let emailSuccess = false;
  let emailError: string | null = null;

  if (channel === "whatsapp") {
    // WhatsApp only mode: skip email delivery (operator sends directly via pre-filled WhatsApp chat)
    emailSuccess = true;
  } else if (isFollowUp) {
    // Send follow-up email template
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
        currency: quoteCurrency,
      }),
      text: quoteFollowUpText({
        customerName: quote.lead.customerName,
        businessName: quote.business.name,
        serviceType: quote.lead.serviceType,
        totalPence: quote.total,
        acceptUrl,
        currency: quoteCurrency,
      }),
    });
    emailSuccess = emailRes.success;
    emailError = emailRes.error || null;
  } else {
    // Send initial quote email to customer
    const emailRes = await sendEmail({
      to: quote.lead.email,
      replyTo: quote.business.email,
      fromName: quote.business.name,
      subject: `Quote from ${quote.business.name} — ${formatAmount(quote.total, quoteCurrency)}`,
      html: quoteEmailHtml({
        customerName: quote.lead.customerName,
        businessName: quote.business.name,
        lineItems,
        subtotalPence: quote.subtotal,
        discountPence: quote.discountPence,
        taxRateBps: quote.taxRateBps,
        taxPence: quote.taxPence,
        deliveryFeePence: quote.deliveryFeePence,
        notes: quote.notes,
        totalPence: quote.total,
        acceptUrl,
        currency: quoteCurrency,
      }),
      text: quoteEmailText({
        customerName: quote.lead.customerName,
        businessName: quote.business.name,
        lineItems,
        subtotalPence: quote.subtotal,
        discountPence: quote.discountPence,
        taxRateBps: quote.taxRateBps,
        taxPence: quote.taxPence,
        deliveryFeePence: quote.deliveryFeePence,
        notes: quote.notes,
        totalPence: quote.total,
        acceptUrl,
        currency: quoteCurrency,
      }),
    });
    emailSuccess = emailRes.success;
    emailError = emailRes.error || null;
  }

  // Update Quote record only when delivery succeeded or WhatsApp channel was chosen
  const updated = emailSuccess
    ? await prisma.quote.update({
        where: { id: quote.id },
        data: {
          status: "SENT",
          sentAt: quote.sentAt || new Date(),
          ...(isFollowUp ? { followUpSentAt: new Date() } : {}),
        },
      })
    : quote;

  // Update Lead status to QUOTED only when quote was delivered
  if (emailSuccess && quote.lead.status !== "WON" && quote.lead.status !== "LOST") {
    await prisma.lead.update({
      where: { id: quote.leadId },
      data: { status: "QUOTED" },
    });
  }

  const eventType =
    channel === "whatsapp"
      ? isFollowUp
        ? "quote.followup_whatsapp"
        : "quote.sent_whatsapp"
      : emailSuccess
      ? isFollowUp
        ? "quote.followup_sent"
        : "quote.sent"
      : "quote.send_failed";

  const detail =
    channel === "whatsapp"
      ? isFollowUp
        ? `Follow-up shared via WhatsApp with ${quote.lead.customerName} (${quote.lead.phone || "No phone number"})`
        : `Quote shared via WhatsApp with ${quote.lead.customerName} (${quote.lead.phone || "No phone number"})`
      : emailSuccess
      ? isFollowUp
        ? `Follow-up reminder sent to ${quote.lead.email}`
        : `Quote sent to ${quote.lead.email}`
      : `Failed to send email: ${emailError}`;

  // Log activity
  await prisma.activityLog.create({
    data: {
      businessId: session.user.businessId,
      leadId: quote.leadId,
      quoteId: quote.id,
      entityType: "quote",
      entityId: quote.id,
      eventType,
      status: emailSuccess ? "SUCCESS" : "FAILURE",
      detail,
    },
  });

  if (channel !== "whatsapp" && !emailSuccess) {
    return NextResponse.json(
      {
        ok: false,
        error: emailError || "Failed to send email. Check your email configuration or send via WhatsApp / Copy Link.",
        quote: updated,
        channel,
        kind,
      },
      { status: 502 }
    );
  }

  return NextResponse.json({ ok: true, quote: updated, channel, kind });
}
