import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { quoteEmailHtml, quoteEmailText, LineItem } from "@/lib/email-templates/quote-email";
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

  let channel = "email";
  try {
    const body = await request.json();
    if (body?.channel === "whatsapp") {
      channel = "whatsapp";
    }
  } catch {
    // No body or not JSON, default to email
  }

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
    // WhatsApp only mode: skip email delivery
    emailSuccess = true;
  } else {
    // Send email to customer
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

  // Log activity
  await prisma.activityLog.create({
    data: {
      businessId: session.user.businessId,
      leadId: quote.leadId,
      quoteId: quote.id,
      entityType: "quote",
      entityId: quote.id,
      eventType: channel === "whatsapp" ? "quote.sent_whatsapp" : emailSuccess ? "quote.sent" : "quote.send_failed",
      status: emailSuccess ? "SUCCESS" : "FAILURE",
      detail:
        channel === "whatsapp"
          ? `Quote shared via WhatsApp with ${quote.lead.customerName} (${quote.lead.phone || "No phone number"})`
          : emailSuccess
          ? `Quote sent to ${quote.lead.email}`
          : `Failed to send email: ${emailError}`,
    },
  });

  return NextResponse.json({ ok: true, quote: updated, channel });
}
