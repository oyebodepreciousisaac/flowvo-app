import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isSameOrigin } from "@/lib/security";

const createLeadSchema = z.object({
  customerName: z.string().trim().min(2, "Customer name is required").max(120),
  phone: z.string().trim().min(5, "Phone number is required").max(40),
  email: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine(
      (val) => val === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
      "Please enter a valid email address"
    ),
  serviceType: z.string().trim().min(2, "Service or item requested is required").max(150),
  description: z.string().trim().min(3, "Please enter a brief note or description").max(2000),
  source: z.string().trim().max(80).optional().nullable(),
});

export async function GET(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = request.nextUrl;
  const q = (searchParams.get("q") || "").trim();
  const status = (searchParams.get("status") || "ALL").toUpperCase();
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "50", 10) || 50));

  const where = {
    businessId: session.user.businessId,
    ...(status !== "ALL" ? { status } : {}),
    ...(q
      ? {
          OR: [
            { customerName: { contains: q, mode: "insensitive" as const } },
            { email: { contains: q, mode: "insensitive" as const } },
            { phone: { contains: q, mode: "insensitive" as const } },
            { serviceType: { contains: q, mode: "insensitive" as const } },
            { description: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [leads, totalCount] = await Promise.all([
    prisma.lead.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.lead.count({ where }),
  ]);

  return NextResponse.json({
    ok: true,
    leads,
    totalCount,
    page,
    totalPages: Math.max(1, Math.ceil(totalCount / limit)),
  });
}

export async function POST(request: NextRequest) {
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

  const parsed = createLeadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", fields: parsed.error.flatten().fieldErrors },
      { status: 422 }
    );
  }

  const { customerName, phone, email, serviceType, description, source } = parsed.data;

  const lead = await prisma.lead.create({
    data: {
      businessId: session.user.businessId,
      customerName,
      phone,
      email: email.toLowerCase(),
      serviceType,
      description,
      source: source || "Manual entry (WhatsApp / Call)",
      status: "NEW",
    },
  });

  await prisma.activityLog.create({
    data: {
      businessId: session.user.businessId,
      leadId: lead.id,
      entityType: "lead",
      entityId: lead.id,
      eventType: "lead.created",
      status: "SUCCESS",
      detail: `Manually recorded request for ${serviceType} (${lead.source})`,
    },
  });

  return NextResponse.json({ ok: true, leadId: lead.id, lead }, { status: 201 });
}

