import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { isSameOrigin, decryptField, getCanonicalOrigin } from "@/lib/security";
import { invoiceEmailHtml, invoiceEmailText } from "@/lib/email-templates/invoice-email";
import { parseBusinessBankDetails } from "@/lib/bank-details";
import { LineItem } from "@/lib/email-templates/quote-email";
import { formatAmount } from "@/lib/currency";
import { generateInvoiceToken, getPublicInvoicePath, hasUsableEmail } from "@/lib/invoice";
import { initializePaystackTransaction, getEffectivePaystackSecretKey } from "@/lib/paystack";
import { createStripeCheckoutSession, getEffectiveStripeSecretKey } from "@/lib/stripe";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  const invoice = await prisma.invoice.findFirst({
    where: {
      id,
      businessId: session.user.businessId,
    },
    include: {
      business: true,
    },
  });

  if (!invoice) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  if (invoice.status === "PAID") {
    return NextResponse.json(
      { error: "This invoice is already paid and cannot be re-sent as unpaid." },
      { status: 409 }
    );
  }

  let channel = "email";
  try {
    const body = await request.json();
    if (body?.channel === "whatsapp") {
      channel = "whatsapp";
    }
  } catch {
    // No body or not JSON, default to email
  }

  if (channel !== "whatsapp" && !hasUsableEmail(invoice.customerEmail)) {
    return NextResponse.json(
      { error: "This customer does not have an email address. Send via WhatsApp or copy the invoice link instead." },
      { status: 400 }
    );
  }

  const gatewayCustomerEmail = hasUsableEmail(invoice.customerEmail)
    ? invoice.customerEmail
    : invoice.business.email;

  const ensuredInvoiceToken = invoice.invoiceToken || generateInvoiceToken();
  const publicPath = getPublicInvoicePath({ id: invoice.id, invoiceToken: ensuredInvoiceToken });
  const currency = (invoice.currency || invoice.business.currency || "NGN").toUpperCase();
  const origin = getCanonicalOrigin(request.nextUrl.origin);

  let paymentLinkUrl = invoice.paymentLinkUrl;
  let paymentReference = invoice.paymentReference;
  let gatewayPaymentId = invoice.gatewayPaymentId;
  let paymentWarning: string | null = null;

  // If online payments are enabled for this business, generate payment link if not already generated
  if (invoice.business.paymentsEnabled && !paymentLinkUrl) {
    const gateway = invoice.business.paymentGateway || "PAYSTACK";

    if (gateway === "PAYSTACK") {
      const customPaystackKey = decryptField(invoice.business.paystackSecretKey);
      const paystackKey = getEffectivePaystackSecretKey(customPaystackKey);
      if (paystackKey) {
        if (!invoice.business.paystackSubaccountCode && !customPaystackKey) {
          paymentWarning =
            "Paystack online checkout link was skipped because no payout bank account is linked yet. Link your bank in Settings → Bank & Payments.";
        } else {
          try {
            const ref = paymentReference || `SETTLEVO_${invoice.id}_${Date.now()}`;
            const subaccountCode = invoice.business.paystackSubaccountCode || undefined;
            const initRes = await initializePaystackTransaction({
              secretKey: paystackKey,
              email: gatewayCustomerEmail,
              amountInKobo: invoice.total,
              currency,
              reference: ref,
              subaccount: subaccountCode,
              callbackUrl: `${origin}${publicPath}?paid=true`,
              metadata: {
                invoiceId: invoice.id,
                invoiceNumber: invoice.invoiceNumber,
                businessId: invoice.businessId,
                subaccount: subaccountCode,
              },
            });

            if (initRes.status && initRes.data?.authorization_url) {
              paymentLinkUrl = initRes.data.authorization_url;
              paymentReference = ref;
            } else {
              paymentWarning =
                initRes.message?.toLowerCase().includes("subaccount")
                  ? "Your linked Paystack bank subaccount needs to be refreshed for live mode. Re-activate Direct Payouts in Settings → Bank & Payments."
                  : initRes.message || "Could not create Paystack checkout link for this invoice.";
            }
          } catch (err) {
            console.error("Failed to generate Paystack link:", err);
            paymentWarning = "Could not connect to Paystack to generate an online payment link.";
          }
        }
      }
    } else if (gateway === "STRIPE") {
      const stripeKey = getEffectiveStripeSecretKey(decryptField(invoice.business.stripeSecretKey));
      if (stripeKey) {
        try {
          const sessionRes = await createStripeCheckoutSession({
            secretKey: stripeKey,
            customerEmail: gatewayCustomerEmail,
            amountInCents: invoice.total,
            currency,
            invoiceNumber: invoice.invoiceNumber,
            successUrl: `${origin}${publicPath}?paid=true&session_id={CHECKOUT_SESSION_ID}`,
            cancelUrl: `${origin}${publicPath}?canceled=true`,
            metadata: {
              invoiceId: invoice.id,
              businessId: invoice.businessId,
            },
          });

          if (sessionRes.url) {
            paymentLinkUrl = sessionRes.url;
            gatewayPaymentId = sessionRes.id || null;
          } else if (sessionRes.error?.message) {
            paymentWarning = sessionRes.error.message;
          }
        } catch (err) {
          console.error("Failed to generate Stripe link:", err);
          paymentWarning = "Could not connect to Stripe to generate an online payment link.";
        }
      }
    }
  }

  let lineItems: LineItem[] = [];
  try {
    lineItems = JSON.parse(invoice.lineItems);
  } catch {
    lineItems = [];
  }

  const formattedTotal = formatAmount(invoice.total, currency);
  const viewInvoiceUrl = `${origin}${publicPath}`;

  const bankDetails = parseBusinessBankDetails(invoice.business);

  let emailSuccess = false;
  let emailError: string | null = null;

  if (channel === "whatsapp") {
    emailSuccess = true;
  } else {
    // Send email
    const emailRes = await sendEmail({
      to: invoice.customerEmail,
      replyTo: invoice.business.email,
      fromName: invoice.business.name,
      tags: [
        { name: "invoiceId", value: invoice.id },
        { name: "businessId", value: invoice.businessId },
      ],
      subject: `Invoice ${invoice.invoiceNumber} from ${invoice.business.name} — ${formattedTotal}`,
      html: invoiceEmailHtml({
        invoiceNumber: invoice.invoiceNumber,
        customerName: invoice.customerName,
        businessName: invoice.business.name,
        lineItems,
        subtotalPence: invoice.subtotal,
        discountPence: invoice.discountPence,
        taxRateBps: invoice.taxRateBps,
        taxPence: invoice.taxPence,
        deliveryFeePence: invoice.deliveryFeePence,
        notes: invoice.notes,
        totalPence: invoice.total,
        dueDate: invoice.dueDate,
        paymentDetails: bankDetails.formattedDisplay || null,
        currency,
        paymentLinkUrl,
        viewInvoiceUrl,
      }),
      text: invoiceEmailText({
        invoiceNumber: invoice.invoiceNumber,
        customerName: invoice.customerName,
        businessName: invoice.business.name,
        lineItems,
        subtotalPence: invoice.subtotal,
        discountPence: invoice.discountPence,
        taxRateBps: invoice.taxRateBps,
        taxPence: invoice.taxPence,
        deliveryFeePence: invoice.deliveryFeePence,
        notes: invoice.notes,
        totalPence: invoice.total,
        dueDate: invoice.dueDate,
        paymentDetails: bankDetails.formattedDisplay || null,
        currency,
        paymentLinkUrl,
        viewInvoiceUrl,
      }),
    });
    emailSuccess = emailRes.success;
    emailError = emailRes.error || null;
  }

  // Update status only when sent/shared; preserve existing status if email delivery failed
  const nextStatus =
    channel === "whatsapp" || emailSuccess
      ? invoice.status === "OVERDUE"
        ? "OVERDUE"
        : "SENT"
      : invoice.status;

  const updatedInvoice = await prisma.invoice.update({
    where: { id: invoice.id },
    data: {
      status: nextStatus,
      ...(invoice.invoiceToken ? {} : { invoiceToken: ensuredInvoiceToken }),
      ...(channel === "whatsapp" || emailSuccess ? { sentAt: invoice.sentAt || new Date() } : {}),
      emailDeliveryStatus: channel === "whatsapp" ? "NOT_SENT" : emailSuccess ? "DELIVERED" : "PENDING",
      currency,
      ...(paymentLinkUrl ? { paymentLinkUrl } : {}),
      ...(paymentReference ? { paymentReference } : {}),
      ...(gatewayPaymentId ? { gatewayPaymentId } : {}),
    },
  });

  // Log activity
  await prisma.activityLog.create({
    data: {
      businessId: session.user.businessId,
      leadId: invoice.leadId,
      quoteId: invoice.quoteId,
      jobId: invoice.jobId,
      invoiceId: invoice.id,
      entityType: "invoice",
      entityId: invoice.id,
      eventType: channel === "whatsapp" ? "invoice.sent_whatsapp" : emailSuccess ? "invoice.sent" : "invoice.send_failed",
      status: emailSuccess ? "SUCCESS" : "FAILURE",
      detail:
        channel === "whatsapp"
          ? `Invoice ${invoice.invoiceNumber} shared via WhatsApp with customer (${formattedTotal})`
          : emailSuccess
          ? `Invoice ${invoice.invoiceNumber} sent to ${invoice.customerEmail} (${formattedTotal})${paymentLinkUrl ? " with online payment link" : ""}`
          : `Email delivery failed: ${emailError}`,
    },
  });

  if (channel !== "whatsapp" && !emailSuccess) {
    return NextResponse.json(
      {
        ok: false,
        error: emailError || "Failed to send invoice email. Check email settings or use WhatsApp / Copy Link.",
        invoice: updatedInvoice,
        channel,
      },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    invoice: updatedInvoice,
    channel,
    ...(paymentWarning ? { paymentWarning } : {}),
  });
}
