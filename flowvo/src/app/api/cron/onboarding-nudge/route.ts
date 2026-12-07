import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { buildRealBusinessBaseWhere } from "@/lib/admin-telemetry";
import {
  buildCheckInEmail,
  buildFirstQuoteNudgeEmail,
  buildFirstRequestNudgeEmail,
} from "@/lib/email-templates/onboarding-nudge";
import { getCanonicalOrigin, timingSafeCompare } from "@/lib/security";

export async function GET(request: NextRequest) {
  return handleOnboardingCron(request);
}

export async function POST(request: NextRequest) {
  return handleOnboardingCron(request);
}

/**
 * Pure selector deciding which behaviour-based onboarding email (if any) a business should receive next.
 * Never prompts a user to create a request/quote if they already created one.
 */
export function selectNextOnboardingStep(params: {
  createdAt: Date;
  onboardingStepSent: number;
  lastOnboardingEmailAt: Date | null;
  leadsCount: number;
  quotesCount: number;
  jobsCount: number;
  invoicesCount: number;
  now?: Date;
}): 1 | 2 | 3 | null {
  const now = params.now ?? new Date();
  const ageHours = (now.getTime() - params.createdAt.getTime()) / (60 * 60 * 1000);

  // Respect at least a 20-hour cooldown between automated onboarding emails
  if (params.lastOnboardingEmailAt) {
    const hoursSinceLast =
      (now.getTime() - params.lastOnboardingEmailAt.getTime()) / (60 * 60 * 1000);
    if (hoursSinceLast < 20) return null;
  }

  // Stage 1: Registered >= 24h ago and still has 0 customer requests/leads
  if (
    params.onboardingStepSent < 1 &&
    ageHours >= 24 &&
    params.leadsCount === 0 &&
    params.quotesCount === 0 &&
    params.invoicesCount === 0
  ) {
    return 1;
  }

  // Stage 2: Registered >= 48h ago and still has 0 quotes
  if (
    params.onboardingStepSent < 2 &&
    ageHours >= 48 &&
    params.quotesCount === 0 &&
    params.invoicesCount === 0
  ) {
    return 2;
  }

  // Stage 3: Registered >= 72h ago, check-in hasn't been sent yet
  if (params.onboardingStepSent < 3 && ageHours >= 72) {
    return 3;
  }

  return null;
}

async function handleOnboardingCron(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  const xCronSecret = request.headers.get("x-cron-secret");
  const providedSecret = authHeader?.replace(/^Bearer\s+/i, "") ?? xCronSecret;

  if (!cronSecret) {
    if (process.env.NODE_ENV !== "test") {
      return NextResponse.json(
        { error: "CRON_SECRET not configured on server" },
        { status: 500 }
      );
    }
  } else if (!providedSecret || !timingSafeCompare(providedSecret, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const candidates = await prisma.business.findMany({
    where: {
      ...buildRealBusinessBaseWhere(),
      onboardingStepSent: { lt: 3 },
      createdAt: {
        gte: fourteenDaysAgo,
        lte: oneDayAgo,
      },
    },
    select: {
      id: true,
      name: true,
      email: true,
      createdAt: true,
      onboardingStepSent: true,
      lastOnboardingEmailAt: true,
      _count: {
        select: {
          leads: true,
          quotes: true,
          jobs: true,
          invoices: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
    take: 100,
  });

  const origin = getCanonicalOrigin(request.nextUrl.origin);
  let sentCount = 0;
  const results: Array<{ businessId: string; step: number; status: string }> = [];

  for (const biz of candidates) {
    const nextStep = selectNextOnboardingStep({
      createdAt: biz.createdAt,
      onboardingStepSent: biz.onboardingStepSent,
      lastOnboardingEmailAt: biz.lastOnboardingEmailAt,
      leadsCount: biz._count.leads,
      quotesCount: biz._count.quotes,
      jobsCount: biz._count.jobs,
      invoicesCount: biz._count.invoices,
      now,
    });

    if (!nextStep) continue;

    // Atomic claim prevents duplicate onboarding nudges across concurrent runs
    const claimed = await prisma.business.updateMany({
      where: {
        id: biz.id,
        onboardingStepSent: biz.onboardingStepSent,
      },
      data: {
        onboardingStepSent: nextStep,
        lastOnboardingEmailAt: now,
      },
    });
    if (claimed.count === 0) continue;

    const payload =
      nextStep === 1
        ? buildFirstRequestNudgeEmail({ businessName: biz.name, origin })
        : nextStep === 2
        ? buildFirstQuoteNudgeEmail({ businessName: biz.name, origin })
        : buildCheckInEmail({ businessName: biz.name, origin });

    const emailRes = await sendEmail({
      to: biz.email,
      fromName: "Settlevo",
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
    });

    if (emailRes.success) {
      await prisma.activityLog.create({
        data: {
          businessId: biz.id,
          entityType: "business",
          entityId: biz.id,
          eventType: `onboarding.nudge_${nextStep}_sent`,
          status: "SUCCESS",
          detail: `Behaviour-based onboarding nudge stage ${nextStep} sent to ${biz.email}`,
        },
      });
      sentCount++;
      results.push({ businessId: biz.id, step: nextStep, status: "sent" });
    } else {
      await prisma.business.updateMany({
        where: { id: biz.id, onboardingStepSent: nextStep },
        data: {
          onboardingStepSent: biz.onboardingStepSent,
          lastOnboardingEmailAt: biz.lastOnboardingEmailAt,
        },
      });
      results.push({ businessId: biz.id, step: nextStep, status: "failed" });
    }
  }

  return NextResponse.json({
    ok: true,
    checked: candidates.length,
    sent: sentCount,
    results,
  });
}
