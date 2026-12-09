import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";
import { getPlatformAdminSession, isPlatformAdminEmail } from "@/lib/platform-admin";
import { isSameOrigin } from "@/lib/security";

const updateBusinessAdminSchema = z.object({
  adminNotes: z
    .string()
    .trim()
    .max(1000, "Admin notes must be 1000 characters or fewer")
    .nullable(),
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
    return NextResponse.json({ error: "Invalid business ID" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = updateBusinessAdminSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid business admin update payload" }, { status: 400 });
    }

    const existing = await prisma.business.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Business not found" }, { status: 404 });
    }

    const updated = await prisma.business.update({
      where: { id },
      data: { adminNotes: parsed.data.adminNotes || null },
      select: { id: true, adminNotes: true, updatedAt: true },
    });

    return NextResponse.json({ ok: true, business: updated });
  } catch (err) {
    console.error("[admin business PATCH]", err);
    return NextResponse.json({ error: "Failed to save business admin note" }, { status: 500 });
  }
}
