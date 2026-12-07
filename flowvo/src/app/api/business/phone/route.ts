import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isSameOrigin } from "@/lib/security";
import { businessPhoneSchema } from "@/lib/phone";

const phonePatchSchema = z.object({
  phone: businessPhoneSchema,
});

/**
 * Lightweight endpoint for existing businesses that signed up before
 * WhatsApp/phone capture was added at registration.
 */
export async function PATCH(request: NextRequest) {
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

  const parsed = phonePatchSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || "Please enter a valid WhatsApp or phone number";
    return NextResponse.json(
      { error: firstIssue, fields: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const normalizedPhone = parsed.data.phone.trim();

  const existing = await prisma.business.findUnique({
    where: { id: session.user.businessId },
    select: { notificationPhone: true },
  });

  if (!existing) {
    return NextResponse.json({ error: "Business not found" }, { status: 404 });
  }

  const nextNotificationPhone = existing.notificationPhone?.trim()
    ? existing.notificationPhone.trim()
    : normalizedPhone;

  const updated = await prisma.business.update({
    where: { id: session.user.businessId },
    data: {
      phone: normalizedPhone,
      notificationPhone: nextNotificationPhone,
    },
    select: {
      phone: true,
      notificationPhone: true,
    },
  });

  return NextResponse.json({
    ok: true,
    phone: updated.phone,
    notificationPhone: updated.notificationPhone,
  });
}
