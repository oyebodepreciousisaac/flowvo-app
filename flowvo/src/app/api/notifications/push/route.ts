import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isSafePushEndpointUrl, isSameOrigin } from "@/lib/security";
import {
  getPublicVapidKey,
  isWebPushConfigured,
  parsePushSubscriptions,
} from "@/lib/web-push";

const subscribeSchema = z.object({
  subscription: z.object({
    endpoint: z
      .string()
      .url()
      .max(2000)
      .refine((val) => isSafePushEndpointUrl(val), "Unsupported or unsafe Web Push endpoint URL."),
    keys: z.object({
      p256dh: z.string().min(10).max(500),
      auth: z.string().min(5).max(500),
    }),
  }),
});

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const business = await prisma.business.findUnique({
    where: { id: session.user.businessId },
    select: { pushSubscriptions: true },
  });

  const subs = parsePushSubscriptions(business?.pushSubscriptions);

  return NextResponse.json({
    configured: isWebPushConfigured(),
    publicKey: getPublicVapidKey(),
    subscriptionCount: subs.length,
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

  const parsed = subscribeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid push subscription payload" },
      { status: 422 }
    );
  }

  const { subscription } = parsed.data;
  const business = await prisma.business.findUnique({
    where: { id: session.user.businessId },
    select: { pushSubscriptions: true },
  });

  const existing = parsePushSubscriptions(business?.pushSubscriptions);
  const deduped = existing.filter((s) => s.endpoint !== subscription.endpoint);
  // Keep latest 20 registered devices per business
  const nextSubs = [...deduped, subscription].slice(-20);

  await prisma.business.update({
    where: { id: session.user.businessId },
    data: { pushSubscriptions: JSON.stringify(nextSubs) },
  });

  return NextResponse.json({ ok: true, subscriptionCount: nextSubs.length });
}

export async function DELETE(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let endpoint: string | undefined;
  try {
    const body = (await request.json()) as { endpoint?: string };
    endpoint = body?.endpoint;
  } catch {
    endpoint = undefined;
  }

  if (!endpoint) {
    return NextResponse.json({ error: "Endpoint is required" }, { status: 400 });
  }

  const business = await prisma.business.findUnique({
    where: { id: session.user.businessId },
    select: { pushSubscriptions: true },
  });

  const existing = parsePushSubscriptions(business?.pushSubscriptions);
  const nextSubs = existing.filter((s) => s.endpoint !== endpoint);

  await prisma.business.update({
    where: { id: session.user.businessId },
    data: { pushSubscriptions: JSON.stringify(nextSubs) },
  });

  return NextResponse.json({ ok: true, subscriptionCount: nextSubs.length });
}
