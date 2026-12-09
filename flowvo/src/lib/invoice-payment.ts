import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { isValidGoogleReviewUrl } from "@/lib/review";
import { reviewRequestHtml, reviewRequestText } from "@/lib/email-templates/review-request";
import { formatAmount } from "@/lib/currency";
import { getEffectivePaystackSecretKey, initializePaystackTransaction, verifyPaystackTransaction } from "@/lib/paystack";
import { getEffectiveStripeSecretKey, createStripeCheckoutSession, retrieveStripeCheckoutSession } from "@/lib/stripe";
import { decryptField, getCanonicalOrigin } from "@/lib/security";
import { sendPushNotificationToBusiness } from "@/lib/web-push";
import { getPublicInvoicePath, hasUsableEmail } from "@/lib/invoice";

export async function processInvoicePaymentSuccess({
  invoiceId,
  gatewayPaymentId,
  paymentReference,
  origin,
}: {
  invoiceId: string;
  gatewayPaymentId?: string;
  paymentReference?: string;
  origin?: string;
}) {
  const safeOrigin = getCanonicalOrigin(origin);
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      business: true,
      job: true,
      lead: true,
      reviewRequests: true,
    },
  });

  if (!invoice) {
    throw new Error(`Invoice ${invoiceId} not found`);
  }

  // Idempotency: if already PAID, do not double-process
  if (invoice.status === "PAID") {
    return { ok: true, alreadyPaid: true, invoice };
  }

  // Atomic DB-level transition lock: prevents concurrent webhook + return-URL double-processing
  let updatedInvoice;
  try {
    updatedInvoice = await prisma.invoice.update({
      where: {
        id: invoice.id,
        status: { not: "PAID" },
      },
      data: {
        status: "PAID",
        paidAt: invoice.paidAt || new Date(),
        ...(gatewayPaymentId ? { gatewayPaymentId } : {}),
        ...(paymentReference ? { paymentReference } : {}),
      },
    });
  } catch (err: unknown) {
    const code = typeof err === "object" && err !== null && "code" in err ? (err as { code?: string }).code : undefined;
    if (code === "P2025") {
      return { ok: true, alreadyPaid: true, invoice };
    }
    throw err;
  }

  // Log activity
  await prisma.activityLog.create({
    data: {
      businessId: invoice.businessId,
      leadId: invoice.leadId,
      quoteId: invoice.quoteId,
      jobId: invoice.jobId,
      invoiceId: invoice.id,
      entityType: "invoice",
      entityId: invoice.id,
      eventType: "invoice.paid",
      status: "SUCCESS",
      detail: `Invoice ${invoice.invoiceNumber} marked as paid (${formatAmount(invoice.total, invoice.currency)})`,
    },
  });

  void sendPushNotificationToBusiness(invoice.businessId, {
    title: `Payment Received: ${formatAmount(invoice.total, invoice.currency)}`,
    body: `${invoice.customerName} paid invoice ${invoice.invoiceNumber}.`,
    url: `/invoices/${invoice.id}`,
    tag: `invoice-paid-${invoice.id}`,
  });

  if (!hasUsableEmail(invoice.customerEmail)) {
    return { ok: true, invoice: updatedInvoice };
  }

  // Review request trigger (Slice 6)
  let reviewRequest = invoice.reviewRequests[0];

  const priorUnsubscribe = await prisma.reviewRequest.findFirst({
    where: {
      businessId: invoice.businessId,
      customerEmail: invoice.customerEmail.toLowerCase().trim(),
      unsubscribedAt: { not: null },
    },
  });

  if (priorUnsubscribe) {
    if (!reviewRequest) {
      reviewRequest = await prisma.reviewRequest.create({
        data: {
          invoiceId: invoice.id,
          jobId: invoice.jobId,
          businessId: invoice.businessId,
          customerName: invoice.customerName,
          customerEmail: invoice.customerEmail.toLowerCase().trim(),
          status: "PENDING",
          unsubscribedAt: priorUnsubscribe.unsubscribedAt,
          unsubscribeToken: crypto.randomBytes(16).toString("hex"),
        },
      });
    }

    await prisma.activityLog.create({
      data: {
        businessId: invoice.businessId,
        leadId: invoice.leadId,
        quoteId: invoice.quoteId,
        jobId: invoice.jobId,
        invoiceId: invoice.id,
        entityType: "review",
        entityId: reviewRequest.id,
        eventType: "review.blocked_unsubscribed",
        status: "FAILURE",
        detail: `Review request blocked: customer ${invoice.customerEmail} has previously unsubscribed`,
      },
    });

    return { ok: true, invoice: updatedInvoice };
  }

  if (!invoice.business.googleReviewUrl || !isValidGoogleReviewUrl(invoice.business.googleReviewUrl)) {
    if (!reviewRequest) {
      reviewRequest = await prisma.reviewRequest.create({
        data: {
          invoiceId: invoice.id,
          jobId: invoice.jobId,
          businessId: invoice.businessId,
          customerName: invoice.customerName,
          customerEmail: invoice.customerEmail.toLowerCase().trim(),
          status: "PENDING",
          unsubscribeToken: crypto.randomBytes(16).toString("hex"),
        },
      });
    }

    await prisma.activityLog.create({
      data: {
        businessId: invoice.businessId,
        leadId: invoice.leadId,
        quoteId: invoice.quoteId,
        jobId: invoice.jobId,
        invoiceId: invoice.id,
        entityType: "review",
        entityId: reviewRequest.id,
        eventType: "review.blocked_missing_url",
        status: "FAILURE",
        detail: "Review request not sent: Google review URL is missing or invalid in Settings",
      },
    });

    return { ok: true, invoice: updatedInvoice };
  }

  // Eligible to send review request
  const unsubscribeToken = crypto.randomBytes(16).toString("hex");
  if (!reviewRequest) {
    reviewRequest = await prisma.reviewRequest.create({
      data: {
        invoiceId: invoice.id,
        jobId: invoice.jobId,
        businessId: invoice.businessId,
        customerName: invoice.customerName,
        customerEmail: invoice.customerEmail.toLowerCase().trim(),
        status: "PENDING",
        unsubscribeToken,
      },
    });
  }

  const unsubscribeUrl = `${safeOrigin}/unsubscribe/${reviewRequest.unsubscribeToken}`;

  const emailRes = await sendEmail({
    to: invoice.customerEmail,
    replyTo: invoice.business.email,
    fromName: invoice.business.name,
    subject: `How did we do? — ${invoice.business.name}`,
    html: reviewRequestHtml({
      customerName: invoice.customerName,
      businessName: invoice.business.name,
      serviceType: invoice.job?.description ?? null,
      googleReviewUrl: invoice.business.googleReviewUrl,
      unsubscribeUrl,
    }),
    text: reviewRequestText({
      customerName: invoice.customerName,
      businessName: invoice.business.name,
      serviceType: invoice.job?.description ?? null,
      googleReviewUrl: invoice.business.googleReviewUrl,
      unsubscribeUrl,
    }),
  });

  if (emailRes.success) {
    await prisma.reviewRequest.update({
      where: { id: reviewRequest.id },
      data: {
        status: "SENT",
        sentAt: new Date(),
      },
    });

    await prisma.activityLog.create({
      data: {
        businessId: invoice.businessId,
        leadId: invoice.leadId,
        quoteId: invoice.quoteId,
        jobId: invoice.jobId,
        invoiceId: invoice.id,
        entityType: "review",
        entityId: reviewRequest.id,
        eventType: "review.sent",
        status: "SUCCESS",
        detail: `Review request sent to ${invoice.customerEmail}`,
      },
    });
  } else {
    await prisma.activityLog.create({
      data: {
        businessId: invoice.businessId,
        leadId: invoice.leadId,
        quoteId: invoice.quoteId,
        jobId: invoice.jobId,
        invoiceId: invoice.id,
        entityType: "review",
        entityId: reviewRequest.id,
        eventType: "review.failed",
        status: "FAILURE",
        detail: `Failed to send review request: ${emailRes.error}`,
      },
    });
  }

  return { ok: true, invoice: updatedInvoice };
}

export async function generateInvoicePaymentLink({
  invoice,
  business,
  origin,
  callbackPath,
}: {
  invoice: {
    id: string;
    invoiceToken?: string | null;
    invoiceNumber: string;
    customerEmail: string;
    total: number;
    currency: string;
    paymentLinkUrl?: string | null;
    paymentReference?: string | null;
    quoteId?: string | null;
  };
  business: {
    id: string;
    email?: string | null;
    currency?: string;
    paymentsEnabled?: boolean;
    paymentGateway?: string;
    paystackSecretKey?: string | null;
    paystackSubaccountCode?: string | null;
    stripeSecretKey?: string | null;
  };
  origin: string;
  callbackPath?: string;
}): Promise<{ paymentLinkUrl: string | null; paymentReference: string | null; warning?: string }> {
  // If payment link is already generated, return it
  if (invoice.paymentLinkUrl) {
    return {
      paymentLinkUrl: invoice.paymentLinkUrl,
      paymentReference: invoice.paymentReference || null,
    };
  }

  // Respect explicit opt-out until payout bank or gateway keys are configured
  if (business.paymentsEnabled === false) {
    return { paymentLinkUrl: null, paymentReference: invoice.paymentReference || null };
  }

  const currency = (invoice.currency || "NGN").toUpperCase();
  const gateway =
    business.paymentGateway ||
    (["NGN", "GHS", "ZAR", "KES"].includes(currency) ? "PAYSTACK" : "STRIPE");

  let paymentLinkUrl: string | null = null;
  let paymentReference = invoice.paymentReference || null;
  let gatewayPaymentId: string | null = null;
  let warning: string | undefined;

  const defaultViewPath = getPublicInvoicePath(invoice);
  const safeOrigin = getCanonicalOrigin(origin);
  const gatewayCustomerEmail = hasUsableEmail(invoice.customerEmail)
    ? invoice.customerEmail
    : business.email || "noreply@settlevo.app";

  if (gateway === "PAYSTACK" || (!business.paymentGateway && currency === "NGN")) {
    const customPaystackKey = business.paystackSecretKey
      ? decryptField(business.paystackSecretKey)
      : null;
    const paystackKey = getEffectivePaystackSecretKey(customPaystackKey);
    if (paystackKey) {
      try {
        const ref = paymentReference || `SETTLEVO_${invoice.id}_${Date.now()}`;
        const subaccountCode = business.paystackSubaccountCode || undefined;
        const initRes = await initializePaystackTransaction({
          secretKey: paystackKey,
          email: gatewayCustomerEmail,
          amountInKobo: invoice.total,
          currency,
          reference: ref,
          subaccount: subaccountCode,
          callbackUrl: `${safeOrigin}${callbackPath || `${defaultViewPath}?paid=true`}`,
          metadata: {
            invoiceId: invoice.id,
            invoiceNumber: invoice.invoiceNumber,
            businessId: business.id,
            subaccount: subaccountCode,
          },
        });

        if (initRes.status && initRes.data?.authorization_url) {
          paymentLinkUrl = initRes.data.authorization_url;
          paymentReference = ref;
        } else {
          warning = initRes.message || "Could not initialize Paystack checkout link.";
          console.warn("Paystack link initialization rejected:", warning);
        }
      } catch (err) {
        warning = err instanceof Error ? err.message : "Failed to connect to Paystack.";
        console.error("Failed to generate Paystack payment link:", err);
      }
    }
  } else if (gateway === "STRIPE") {
    const customStripeKey = business.stripeSecretKey
      ? decryptField(business.stripeSecretKey)
      : null;
    const stripeKey = getEffectiveStripeSecretKey(customStripeKey);
    if (stripeKey) {
      try {
        const sessionRes = await createStripeCheckoutSession({
          secretKey: stripeKey,
          customerEmail: gatewayCustomerEmail,
          amountInCents: invoice.total,
          currency,
          invoiceNumber: invoice.invoiceNumber,
          successUrl: `${safeOrigin}${callbackPath || `${defaultViewPath}?paid=true`}&session_id={CHECKOUT_SESSION_ID}`,
          cancelUrl: `${safeOrigin}${callbackPath || `${defaultViewPath}?canceled=true`}`,
          metadata: {
            invoiceId: invoice.id,
            businessId: business.id,
          },
        });

        if (sessionRes.url) {
          paymentLinkUrl = sessionRes.url;
          gatewayPaymentId = sessionRes.id || null;
        } else if (sessionRes.error?.message) {
          warning = sessionRes.error.message;
          console.warn("Stripe session creation rejected:", warning);
        }
      } catch (err) {
        warning = err instanceof Error ? err.message : "Failed to connect to Stripe.";
        console.error("Failed to generate Stripe payment link:", err);
      }
    }
  }

  if (paymentLinkUrl) {
    try {
      await prisma.invoice.update({
        where: { id: invoice.id },
        data: {
          paymentLinkUrl,
          ...(paymentReference ? { paymentReference } : {}),
          ...(gatewayPaymentId ? { gatewayPaymentId } : {}),
        },
      });
    } catch (err) {
      console.error("Failed to save payment link on invoice:", err);
    }
  }

  return { paymentLinkUrl, paymentReference, ...(warning ? { warning } : {}) };
}

/**
 * Server-side payment verification for customer return redirects (?paid=true).
 * Never trusts query parameters alone — verifies status, amount, currency, and reference
 * directly against Paystack or Stripe before marking an invoice PAID.
 */
export async function verifyAndConfirmInvoiceReturnPayment({
  invoiceId,
  reference,
  trxref,
  sessionId,
  origin = "http://localhost:3000",
}: {
  invoiceId: string;
  reference?: string | null;
  trxref?: string | null;
  sessionId?: string | null;
  origin?: string;
}): Promise<{ verified: boolean; reason?: string }> {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: { business: true },
  });

  if (!invoice) {
    return { verified: false, reason: "invoice_not_found" };
  }

  if (invoice.status === "PAID") {
    return { verified: true, reason: "already_paid" };
  }

  const expectedCurrency = (invoice.currency || invoice.business.currency || "NGN").toUpperCase();

  // 1. Stripe Checkout Session verification
  const effectiveSessionId = sessionId || (invoice.gatewayPaymentId?.startsWith("cs_") ? invoice.gatewayPaymentId : null);
  if (effectiveSessionId && effectiveSessionId.startsWith("cs_")) {
    const customStripeKey = invoice.business.stripeSecretKey
      ? decryptField(invoice.business.stripeSecretKey)
      : null;
    const stripeKey = getEffectiveStripeSecretKey(customStripeKey);
    if (!stripeKey) {
      return { verified: false, reason: "missing_stripe_key" };
    }

    try {
      const session = await retrieveStripeCheckoutSession(effectiveSessionId, stripeKey);
      const matchesInvoice =
        session.metadata?.invoiceId === invoice.id ||
        session.client_reference_id === invoice.id ||
        (invoice.gatewayPaymentId && invoice.gatewayPaymentId === session.id);

      if (
        matchesInvoice &&
        session.payment_status === "paid" &&
        typeof session.amount_total === "number" &&
        session.amount_total >= invoice.total &&
        (session.currency || "").toUpperCase() === expectedCurrency
      ) {
        await processInvoicePaymentSuccess({
          invoiceId: invoice.id,
          gatewayPaymentId: session.id,
          paymentReference: invoice.paymentReference || session.id,
          origin,
        });
        return { verified: true };
      }
      return { verified: false, reason: "stripe_session_unpaid_or_mismatch" };
    } catch (err) {
      console.error("Stripe return verification failed:", err);
      return { verified: false, reason: "stripe_verify_error" };
    }
  }

  // 2. Paystack transaction verification
  const paystackRef = trxref || reference || invoice.paymentReference;
  if (paystackRef) {
    const customPaystackKey = invoice.business.paystackSecretKey
      ? decryptField(invoice.business.paystackSecretKey)
      : null;
    const paystackKey = getEffectivePaystackSecretKey(customPaystackKey);
    if (!paystackKey) {
      return { verified: false, reason: "missing_paystack_key" };
    }

    try {
      const verification = await verifyPaystackTransaction(paystackRef, customPaystackKey);
      const tx = verification.data;
      const metaInvoiceId = tx?.metadata?.invoiceId;
      const matchesInvoice =
        metaInvoiceId === invoice.id ||
        (invoice.paymentReference && invoice.paymentReference === paystackRef);

      if (
        verification.status &&
        tx?.status === "success" &&
        matchesInvoice &&
        typeof tx.amount === "number" &&
        tx.amount >= invoice.total &&
        (tx.currency || "").toUpperCase() === expectedCurrency
      ) {
        await processInvoicePaymentSuccess({
          invoiceId: invoice.id,
          gatewayPaymentId: String(tx.id),
          paymentReference: tx.reference || paystackRef,
          origin,
        });
        return { verified: true };
      }
      return { verified: false, reason: "paystack_unpaid_or_mismatch" };
    } catch (err) {
      console.error("Paystack return verification failed:", err);
      return { verified: false, reason: "paystack_verify_error" };
    }
  }

  return { verified: false, reason: "no_verifiable_gateway_reference" };
}

