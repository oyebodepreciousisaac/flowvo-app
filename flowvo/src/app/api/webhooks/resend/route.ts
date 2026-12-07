import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { Invoice } from "@prisma/client";
import { timingSafeCompare } from "@/lib/security";

/**
 * Verifies Resend (Svix) webhook signature:
 *   HMAC-SHA256(`${svixId}.${svixTimestamp}.${rawBody}`, base64Decode(secret.replace(/^whsec_/, "")))
 */
export function verifyResendSvixSignature({
  rawBody,
  svixId,
  svixTimestamp,
  svixSignature,
  secret,
  nowSec = Math.floor(Date.now() / 1000),
}: {
  rawBody: string;
  svixId: string | null;
  svixTimestamp: string | null;
  svixSignature: string | null;
  secret: string;
  nowSec?: number;
}): boolean {
  if (!svixId || !svixTimestamp || !svixSignature || !secret) {
    return false;
  }

  if (!/^\d+$/.test(svixTimestamp.trim())) {
    return false;
  }
  const ts = Number(svixTimestamp.trim());
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > 300) {
    return false;
  }

  const cleanSecret = secret.trim().replace(/^whsec_/, "");
  let secretBytes: Buffer;
  try {
    secretBytes = Buffer.from(cleanSecret, "base64");
    if (secretBytes.length === 0) return false;
  } catch {
    return false;
  }

  const signedContent = `${svixId}.${svixTimestamp}.${rawBody}`;
  const expectedBase64 = crypto
    .createHmac("sha256", secretBytes)
    .update(signedContent, "utf8")
    .digest("base64");

  const expectedBuf = Buffer.from(expectedBase64, "utf8");
  const candidates = svixSignature
    .split(/\s+/)
    .map((part) => part.trim())
    .filter((part) => part.startsWith("v1,"))
    .map((part) => part.slice(3));

  if (candidates.length === 0) return false;

  let matched = false;
  for (const sig of candidates) {
    const sigBuf = Buffer.from(sig, "utf8");
    if (sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      matched = true;
    }
  }
  return matched;
}

export async function POST(request: NextRequest) {
  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json({ error: "Cannot read body" }, { status: 400 });
  }

  const webhookSecret = process.env.RESEND_WEBHOOK_SECRET;
  if (!webhookSecret) {
    if (process.env.NODE_ENV !== "test") {
      return NextResponse.json(
        { error: "Resend webhook secret not configured" },
        { status: 500 }
      );
    }
  } else {
    const svixId = request.headers.get("svix-id");
    const svixTimestamp = request.headers.get("svix-timestamp");
    const svixSignature = request.headers.get("svix-signature");

    const svixValid = verifyResendSvixSignature({
      rawBody,
      svixId,
      svixTimestamp,
      svixSignature,
      secret: webhookSecret,
    });

    // Reject if Svix verification fails; allow legacy bearer header ONLY if explicitly non-whsec_ shared secret
    const legacyProvided =
      request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
      request.headers.get("x-resend-webhook-secret") ||
      request.headers.get("x-webhook-secret");
    const legacyValid =
      !webhookSecret.startsWith("whsec_") &&
      Boolean(legacyProvided && timingSafeCompare(legacyProvided, webhookSecret));

    if (!svixValid && !legacyValid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  try {
    const body = JSON.parse(rawBody);

    const eventType = body.type || body.event;
    const isBounce =
      eventType === "email.bounced" ||
      eventType === "bounce" ||
      eventType === "bounced";

    if (!isBounce) {
      return NextResponse.json({ received: true, ignored: true });
    }

    const data = body.data || body;
    let recipients: string[] = [];

    if (Array.isArray(data.to)) {
      recipients = data.to.map((e: string) => String(e).trim().toLowerCase()).filter((e: string) => e.includes("@"));
    } else if (typeof data.to === "string") {
      recipients = [data.to.trim().toLowerCase()].filter((e) => e.includes("@"));
    } else if (typeof data.recipient === "string") {
      recipients = [data.recipient.trim().toLowerCase()].filter((e) => e.includes("@"));
    } else if (typeof body.recipient === "string") {
      recipients = [body.recipient.trim().toLowerCase()].filter((e) => e.includes("@"));
    }

    const tagsObj =
      data.tags && typeof data.tags === "object" && !Array.isArray(data.tags)
        ? (data.tags as Record<string, string>)
        : {};
    const invoiceId =
      (typeof data.invoiceId === "string" && data.invoiceId) ||
      (typeof body.invoiceId === "string" && body.invoiceId) ||
      (typeof tagsObj.invoiceId === "string" && tagsObj.invoiceId) ||
      null;
    const taggedBusinessId =
      (typeof tagsObj.businessId === "string" && tagsObj.businessId) || null;

    let targetInvoices: Invoice[] = [];

    if (invoiceId) {
      const inv = await prisma.invoice.findFirst({
        where: {
          id: invoiceId,
          ...(taggedBusinessId ? { businessId: taggedBusinessId } : {}),
        },
      });
      if (inv) targetInvoices.push(inv);
    } else if (taggedBusinessId && recipients.length > 0) {
      targetInvoices = await prisma.invoice.findMany({
        where: {
          businessId: taggedBusinessId,
          customerEmail: { in: recipients },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      });
    } else if (recipients.length > 0) {
      // Only allow fallback email lookup if all matched rows belong to ONE single tenant (prevent cross-tenant bleed)
      const candidates = await prisma.invoice.findMany({
        where: {
          customerEmail: { in: recipients },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      });
      const distinctBusinesses = new Set(candidates.map((c) => c.businessId));
      if (distinctBusinesses.size === 1) {
        targetInvoices = candidates;
      }
    }

    let updatedCount = 0;
    for (const inv of targetInvoices) {
      await prisma.invoice.update({
        where: { id: inv.id },
        data: {
          emailDeliveryStatus: "BOUNCED",
        },
      });

      await prisma.activityLog.create({
        data: {
          businessId: inv.businessId,
          leadId: inv.leadId,
          quoteId: inv.quoteId,
          jobId: inv.jobId,
          invoiceId: inv.id,
          entityType: "invoice",
          entityId: inv.id,
          eventType: "invoice.email_bounced",
          status: "FAILURE",
          detail: `Email delivery to ${inv.customerEmail} bounced according to mail server webhook`,
        },
      });

      updatedCount++;
    }

    return NextResponse.json({
      received: true,
      updatedCount,
      matchedInvoices: targetInvoices.map((i) => i.id),
    });
  } catch (error) {
    console.error("Resend webhook error:", error instanceof Error ? error.message : String(error));
    return NextResponse.json({ error: "Invalid webhook payload" }, { status: 400 });
  }
}
