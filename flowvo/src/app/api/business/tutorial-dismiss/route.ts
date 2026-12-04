import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isSameOrigin } from "@/lib/security";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const businessId = session.user.businessId;

  const existing = await prisma.activityLog.findFirst({
    where: {
      businessId,
      eventType: "onboarding.tutorial_dismissed",
    },
    select: { id: true },
  });

  if (!existing) {
    await prisma.activityLog.create({
      data: {
        businessId,
        entityType: "business",
        entityId: businessId,
        eventType: "onboarding.tutorial_dismissed",
        status: "SUCCESS",
        detail: "Completed or dismissed welcome walkthrough",
        notificationRead: true,
        notificationDismissed: true,
      },
    });
  }

  return NextResponse.json({ ok: true });
}
