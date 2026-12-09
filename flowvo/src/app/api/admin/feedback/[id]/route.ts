import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";
import { getPlatformAdminSession, isPlatformAdminEmail } from "@/lib/platform-admin";
import { isSameOrigin } from "@/lib/security";

const updateFeedbackSchema = z
  .object({
    status: z.enum(["OPEN", "REVIEWED", "RESOLVED"]).optional(),
    adminNotes: z.string().trim().max(1000, "Admin notes must be 1000 characters or fewer").nullable().optional(),
  })
  .refine((val) => val.status !== undefined || val.adminNotes !== undefined, {
    message: "Provide at least status or adminNotes to update.",
  });

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [adminSession, tenantSession] = await Promise.all([
    getPlatformAdminSession(),
    getCurrentSession(),
  ]);

  const authorized =
    Boolean(adminSession) ||
    Boolean(tenantSession && isPlatformAdminEmail(tenantSession.user.email));

  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!id || id.length > 64) {
    return NextResponse.json({ error: "Invalid feedback ID" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = updateFeedbackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid feedback update payload" }, { status: 400 });
    }

    const existing = await prisma.feedback.findUnique({
      where: { id },
      select: { id: true, status: true, resolvedAt: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Feedback not found" }, { status: 404 });
    }

    const nextStatus = parsed.data.status;
    let nextResolvedAt: Date | null | undefined = undefined;
    if (nextStatus === "RESOLVED") {
      nextResolvedAt = existing.resolvedAt ?? new Date();
    } else if (nextStatus === "OPEN" || nextStatus === "REVIEWED") {
      nextResolvedAt = null;
    }

    const updated = await prisma.feedback.update({
      where: { id },
      data: {
        ...(nextStatus !== undefined ? { status: nextStatus } : {}),
        ...(parsed.data.adminNotes !== undefined
          ? { adminNotes: parsed.data.adminNotes || null }
          : {}),
        ...(nextResolvedAt !== undefined ? { resolvedAt: nextResolvedAt } : {}),
      },
      select: {
        id: true,
        status: true,
        adminNotes: true,
        resolvedAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({ ok: true, feedback: updated });
  } catch (err) {
    console.error("[admin feedback PATCH]", err);
    return NextResponse.json({ error: "Failed to update feedback" }, { status: 500 });
  }
}
