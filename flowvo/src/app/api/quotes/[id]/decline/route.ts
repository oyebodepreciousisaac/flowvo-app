import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getClientIp, isSameOrigin, rateLimit } from "@/lib/security";
import { sendPushNotificationToBusiness } from "@/lib/web-push";

const QUOTE_DECLINE_LIMIT = 20;
const QUOTE_DECLINE_WINDOW_MS = 15 * 60 * 1000;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: tokenOrId } = await context.params;
  const ip = getClientIp(request);

  const { allowed, retryAfterMs } = rateLimit(
    `quote-decline:${ip}:${tokenOrId}`,
    QUOTE_DECLINE_LIMIT,
    QUOTE_DECLINE_WINDOW_MS
  );
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many attempts. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    );
  }

  // 1. Try finding by quoteToken (public customer decline)
  let quote = await prisma.quote.findUnique({
    where: { quoteToken: tokenOrId },
    include: { lead: true },
  });

  // 2. If not found by token, try finding by ID (requires owner session + CSRF)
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
      include: { lead: true },
    });
  }

  if (!quote) {
    return NextResponse.json({ error: "Quote not found" }, { status: 404 });
  }

  if (quote.status === "DECLINED") {
    return NextResponse.json({ ok: true, message: "Quote is already declined" });
  }

  if (quote.status !== "SENT") {
    return NextResponse.json(
      {
        error:
          quote.status === "ACCEPTED"
            ? "This quote has already been accepted and cannot be declined."
            : "Draft quotes cannot be declined before sending.",
      },
      { status: 409 }
    );
  }

  const transition = await prisma.quote.updateMany({
    where: { id: quote.id, status: "SENT" },
    data: {
      status: "DECLINED",
      declinedAt: quote.declinedAt || new Date(),
    },
  });

  if (transition.count === 0) {
    return NextResponse.json({ error: "Quote status changed. Please refresh." }, { status: 409 });
  }

  const updatedQuote = await prisma.quote.findUnique({
    where: { id: quote.id },
    select: { id: true, status: true, declinedAt: true },
  });

  await prisma.lead.update({
    where: { id: quote.leadId },
    data: { status: "LOST" },
  });

  await prisma.activityLog.create({
    data: {
      businessId: quote.businessId,
      leadId: quote.leadId,
      quoteId: quote.id,
      entityType: "quote",
      entityId: quote.id,
      eventType: "quote.declined",
      status: "SUCCESS",
      detail: `${quote.lead.customerName} declined the quote`,
    },
  });

  void sendPushNotificationToBusiness(quote.businessId, {
    title: "Quote Declined",
    body: `${quote.lead.customerName} declined your quote.`,
    url: `/quotes/${quote.id}`,
    tag: `quote-${quote.id}`,
  });

  return NextResponse.json({ ok: true, quote: updatedQuote });
}
