import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyStripeWebhookSignature } from "@/lib/stripe";
import { getCanonicalOrigin } from "@/lib/security";
import { processInvoicePaymentSuccess } from "@/lib/invoice-payment";

export async function POST(request: NextRequest) {
  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json({ error: "Cannot read body" }, { status: 400 });
  }

  const signature = request.headers.get("stripe-signature");

  // 1. Mandatory Webhook Signature Validation BEFORE JSON.parse or DB lookup
  if (!signature) {
    return NextResponse.json({ error: "Missing stripe-signature header" }, { status: 400 });
  }

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || "";
  if (!webhookSecret) {
    return NextResponse.json(
      { error: "Stripe webhook secret is not configured" },
      { status: 500 }
    );
  }

  const isValid = verifyStripeWebhookSignature(rawBody, signature, webhookSecret);
  if (!isValid) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  let payload: {
    type?: string;
    data?: {
      object?: {
        id?: string;
        client_reference_id?: string | null;
        payment_status?: string;
        status?: string;
        amount_total?: number | null;
        amount_received?: number | null;
        amount?: number | null;
        currency?: string | null;
        metadata?: { invoiceId?: string };
      };
    };
  };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const eventType = payload?.type;
  const dataObject = payload?.data?.object;

  if (eventType !== "checkout.session.completed" && eventType !== "payment_intent.succeeded") {
    return NextResponse.json({ ok: true, message: "Ignored event" });
  }

  const invoiceId =
    typeof (dataObject?.metadata?.invoiceId || dataObject?.client_reference_id) === "string"
      ? (dataObject?.metadata?.invoiceId || dataObject?.client_reference_id)!.trim()
      : null;
  const gatewaySessionOrIntentId =
    typeof dataObject?.id === "string" && dataObject.id.trim().length > 0
      ? dataObject.id.trim()
      : null;

  if (!invoiceId && !gatewaySessionOrIntentId) {
    return NextResponse.json({ error: "No invoice reference in payload" }, { status: 400 });
  }

  const invoice = await prisma.invoice.findFirst({
    where: {
      OR: [
        ...(invoiceId ? [{ id: invoiceId }] : []),
        ...(gatewaySessionOrIntentId
          ? [{ gatewayPaymentId: gatewaySessionOrIntentId }, { paymentReference: gatewaySessionOrIntentId }]
          : []),
      ],
    },
    include: {
      business: {
        select: { id: true, currency: true },
      },
    },
  });

  if (!invoice) {
    return NextResponse.json({ ok: true, message: "Invoice not found for reference" });
  }

  if (eventType === "checkout.session.completed" && dataObject?.payment_status !== "paid") {
    return NextResponse.json({ ok: true, message: "Checkout session not yet paid" });
  }
  if (eventType === "payment_intent.succeeded" && dataObject?.status !== "succeeded") {
    return NextResponse.json({ ok: true, message: "Payment intent not succeeded" });
  }

  const paidAmount = Number(dataObject?.amount_total ?? dataObject?.amount_received ?? dataObject?.amount);
  const paidCurrency = String(dataObject?.currency || "").trim().toUpperCase();
  const expectedCurrency = (invoice.currency || invoice.business.currency || "GBP").toUpperCase();
  if (!Number.isFinite(paidAmount) || paidAmount < invoice.total || !paidCurrency || paidCurrency !== expectedCurrency) {
    return NextResponse.json(
      { error: "Payment amount or currency mismatch" },
      { status: 400 }
    );
  }

  const origin = getCanonicalOrigin(request.nextUrl.origin);
  await processInvoicePaymentSuccess({
    invoiceId: invoice.id,
    gatewayPaymentId: gatewaySessionOrIntentId || undefined,
    paymentReference: gatewaySessionOrIntentId || undefined,
    origin,
  });

  return NextResponse.json({ ok: true, received: true });
}
