import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPaystackWebhookSignature } from "@/lib/paystack";
import { decryptField, getCanonicalOrigin } from "@/lib/security";
import { processInvoicePaymentSuccess } from "@/lib/invoice-payment";

export async function POST(request: NextRequest) {
  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json({ error: "Cannot read body" }, { status: 400 });
  }

  const signature = request.headers.get("x-paystack-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing x-paystack-signature header" }, { status: 401 });
  }

  let payload: {
    event?: string;
    data?: {
      id?: string | number;
      reference?: string;
      amount?: number | string;
      currency?: string;
      metadata?: { invoiceId?: string };
    };
  };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const masterSecretKey = process.env.PAYSTACK_SECRET_KEY || "";
  const event = payload?.event;
  const data = payload?.data;

  // Non-charge.success events verify strictly against master key before acknowledgment
  if (event !== "charge.success" || !data) {
    if (!masterSecretKey) {
      return NextResponse.json(
        { error: "Paystack webhook secret key is not configured" },
        { status: 401 }
      );
    }
    const isValid = verifyPaystackWebhookSignature(rawBody, signature, masterSecretKey);
    if (!isValid) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
    return NextResponse.json({ ok: true, message: "Ignored event" });
  }

  const reference =
    typeof data.reference === "string" && data.reference.trim().length > 0
      ? data.reference.trim()
      : null;
  const invoiceId =
    typeof data.metadata?.invoiceId === "string" && data.metadata.invoiceId.trim().length > 0
      ? data.metadata.invoiceId.trim()
      : null;

  // 1. Verify against platform master Paystack secret FIRST before any DB query when valid
  const masterSigValid = masterSecretKey
    ? verifyPaystackWebhookSignature(rawBody, signature, masterSecretKey)
    : false;

  if (!reference && !invoiceId) {
    if (!masterSigValid) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
    return NextResponse.json({ error: "No invoice reference in payload" }, { status: 400 });
  }

  // Only look up invoice by explicit non-empty identifiers (never pass undefined into OR)
  const orConditions = [
    ...(reference ? [{ paymentReference: reference }] : []),
    ...(invoiceId ? [{ id: invoiceId }] : []),
  ];

  const invoice = await prisma.invoice.findFirst({
    where: { OR: orConditions },
    include: {
      business: {
        select: { id: true, currency: true, paystackSecretKey: true },
      },
    },
  });

  if (!masterSigValid) {
    const customSecretKey = invoice ? decryptField(invoice.business.paystackSecretKey) : null;
    if (!customSecretKey) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
    const customSigValid = verifyPaystackWebhookSignature(rawBody, signature, customSecretKey);
    if (!customSigValid) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
  }

  if (!invoice) {
    return NextResponse.json({ ok: true, message: "Invoice not found for reference" });
  }

  const paidAmount = Number(data.amount);
  const paidCurrency = String(data.currency || "").trim().toUpperCase();
  const expectedCurrency = (invoice.currency || invoice.business.currency || "NGN").toUpperCase();
  if (!Number.isFinite(paidAmount) || paidAmount < invoice.total || !paidCurrency || paidCurrency !== expectedCurrency) {
    return NextResponse.json(
      { error: "Payment amount or currency mismatch" },
      { status: 400 }
    );
  }

  const origin = getCanonicalOrigin(request.nextUrl.origin);
  await processInvoicePaymentSuccess({
    invoiceId: invoice.id,
    gatewayPaymentId: data.id !== undefined ? String(data.id) : undefined,
    paymentReference: reference || undefined,
    origin,
  });

  return NextResponse.json({ ok: true, received: true });
}
