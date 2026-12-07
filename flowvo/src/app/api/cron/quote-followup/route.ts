import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { quoteFollowUpHtml, quoteFollowUpText } from "@/lib/email-templates/quote-followup";
import { getCanonicalOrigin, timingSafeCompare } from "@/lib/security";
import { hasUsableEmail } from "@/lib/invoice-format";

export async function GET(request: NextRequest) {
  return handleCron(request);
}

export async function POST(request: NextRequest) {
  return handleCron(request);
}

async function handleCron(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  const xCronSecret = request.headers.get("x-cron-secret");

  const providedSecret =
    authHeader?.replace(/^Bearer\s+/i, "") ?? xCronSecret;

  if (!cronSecret) {
    if (process.env.NODE_ENV !== "test") {
      return NextResponse.json({ error: "CRON_SECRET not configured on server" }, { status: 500 });
    }
  } else if (!providedSecret || !timingSafeCompare(providedSecret, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Minimum delay is 1 day, filtered by each business's quoteFollowUpDelayDays setting
  const oneDayAgo = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000);

  const potentialQuotes = await prisma.quote.findMany({
    where: {
      status: "SENT",
      sentAt: {
        lt: oneDayAgo,
      },
      followUpSentAt: null,
    },
    include: {
      lead: true,
      business: true,
    },
    orderBy: { sentAt: "asc" },
    take: 150,
  });

  const eligibleQuotes = potentialQuotes
    .filter((quote) => {
      if (!hasUsableEmail(quote.lead.email)) return false;
      const delayDays = quote.business.quoteFollowUpDelayDays ?? 3;
      const cutoff = new Date(Date.now() - delayDays * 24 * 60 * 60 * 1000);
      return quote.sentAt && quote.sentAt < cutoff;
    })
    .slice(0, 100);

  const origin = getCanonicalOrigin(request.nextUrl.origin);
  let sentCount = 0;
  const results = [];

  for (const quote of eligibleQuotes) {
    // Atomic claim prevents overlapping cron runs from double-emailing
    const claimed = await prisma.quote.updateMany({
      where: { id: quote.id, status: "SENT", followUpSentAt: null },
      data: { followUpSentAt: new Date() },
    });
    if (claimed.count === 0) continue;

    const acceptUrl = `${origin}/q/${quote.quoteToken}`;
    const quoteCurrency = (quote.currency || quote.business.currency || "NGN").toUpperCase();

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

    if (emailRes.success) {
      await prisma.activityLog.create({
        data: {
          businessId: quote.businessId,
          leadId: quote.leadId,
          quoteId: quote.id,
          entityType: "quote",
          entityId: quote.id,
          eventType: "quote.followup_sent",
          status: "SUCCESS",
          detail: `Automated 3-day follow-up reminder sent to ${quote.lead.email}`,
        },
      });

      sentCount++;
      results.push({ quoteId: quote.id, status: "sent" });
    } else {
      // Release atomic claim on failure so next cron run can retry
      await prisma.quote.updateMany({
        where: { id: quote.id, status: "SENT" },
        data: { followUpSentAt: null },
      });
      await prisma.activityLog.create({
        data: {
          businessId: quote.businessId,
          leadId: quote.leadId,
          quoteId: quote.id,
          entityType: "quote",
          entityId: quote.id,
          eventType: "quote.followup_failed",
          status: "FAILURE",
          detail: `Automated follow-up failed for ${quote.lead.email}`,
        },
      });
      results.push({ quoteId: quote.id, status: "failed" });
    }
  }

  return NextResponse.json({
    ok: true,
    processed: eligibleQuotes.length,
    sent: sentCount,
    results,
  });
}
