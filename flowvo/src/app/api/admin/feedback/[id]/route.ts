import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";
import { getPlatformAdminSession, isPlatformAdminEmail } from "@/lib/platform-admin";
import { isSameOrigin } from "@/lib/security";

const updateStatusSchema = z.object({
  status: z.enum(["OPEN", "REVIEWED", "RESOLVED"]),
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
    const parsed = updateStatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }

    const existing = await prisma.feedback.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Feedback not found" }, { status: 404 });
    }

    const updated = await prisma.feedback.update({
      where: { id },
      data: { status: parsed.data.status },
      select: { id: true, status: true, updatedAt: true },
    });

    return NextResponse.json({ ok: true, feedback: updated });
  } catch (err) {
    console.error("[admin feedback PATCH]", err);
    return NextResponse.json({ error: "Failed to update feedback status" }, { status: 500 });
  }
}
