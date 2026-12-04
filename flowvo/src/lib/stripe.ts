import crypto from "crypto";

export interface InitializeStripeCheckoutOptions {
  secretKey: string;
  customerEmail: string;
  amountInCents: number;
  currency: string;
  invoiceNumber: string;
  successUrl: string;
  cancelUrl: string;
  metadata?: Record<string, string>;
}

export interface StripeSessionResponse {
  id?: string;
  url?: string;
  error?: { message?: string };
}

export interface StripeCheckoutSessionRetrieveResponse {
  id?: string;
  payment_status?: string;
  status?: string;
  amount_total?: number | null;
  currency?: string | null;
  client_reference_id?: string | null;
  metadata?: Record<string, string>;
  error?: { message?: string };
}

export function getEffectiveStripeSecretKey(customKey?: string | null): string {
  if (customKey && customKey.trim()) return customKey.trim();
  return process.env.STRIPE_SECRET_KEY || "";
}

export function getEffectiveStripePublishableKey(customKey?: string | null): string {
  if (customKey && customKey.trim()) return customKey.trim();
  return process.env.STRIPE_PUBLISHABLE_KEY || "";
}

export async function createStripeCheckoutSession(
  opts: InitializeStripeCheckoutOptions
): Promise<StripeSessionResponse> {
  const { secretKey, customerEmail, amountInCents, currency, invoiceNumber, successUrl, cancelUrl, metadata } = opts;

  const params = new URLSearchParams();
  params.append("mode", "payment");
  params.append("customer_email", customerEmail);
  params.append("success_url", successUrl);
  params.append("cancel_url", cancelUrl);

  params.append("line_items[0][price_data][currency]", currency.toLowerCase());
  params.append("line_items[0][price_data][unit_amount]", String(amountInCents));
  params.append("line_items[0][price_data][product_data][name]", `Invoice ${invoiceNumber}`);
  params.append("line_items[0][quantity]", "1");

  if (metadata) {
    for (const [key, val] of Object.entries(metadata)) {
      params.append(`metadata[${key}]`, String(val));
      params.append(`payment_intent_data[metadata][${key}]`, String(val));
    }
  }

  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey.trim()}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
    signal: AbortSignal.timeout(10_000),
  });

  return res.json();
}

export async function retrieveStripeCheckoutSession(
  sessionId: string,
  secretKey: string
): Promise<StripeCheckoutSessionRetrieveResponse> {
  const res = await fetch(
    `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
    {
      headers: {
        Authorization: `Bearer ${secretKey.trim()}`,
      },
      signal: AbortSignal.timeout(10_000),
    }
  );
  return res.json();
}

export async function testStripeKey(secretKey: string): Promise<{ valid: boolean; error?: string }> {
  try {
    const res = await fetch("https://api.stripe.com/v1/balance", {
      headers: {
        Authorization: `Bearer ${secretKey.trim()}`,
      },
      signal: AbortSignal.timeout(10_000),
    });

    if (res.status === 401 || res.status === 403) {
      return { valid: false, error: "Invalid Stripe Secret Key" };
    }
    return { valid: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to connect to Stripe";
    return { valid: false, error: message };
  }
}

/**
 * Verify Stripe webhook signature (v1 HMAC-SHA256 timestamped, supporting multiple rotated v1 tags).
 */
export function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string
): boolean {
  if (!signatureHeader || !webhookSecret) return false;

  const parts = signatureHeader.split(",").map((p) => p.trim());
  const timestampPart = parts.find((p) => p.startsWith("t="));
  const v1Signatures = parts
    .filter((p) => p.startsWith("v1="))
    .map((p) => p.slice(3).trim())
    .filter(Boolean);

  if (!timestampPart || v1Signatures.length === 0) return false;

  const timestamp = timestampPart.slice(2).trim();
  if (!/^\d+$/.test(timestamp)) return false;

  const timestampNum = Number(timestamp);
  if (!Number.isFinite(timestampNum) || timestampNum <= 0) return false;

  const timeDiff = Math.abs(Date.now() / 1000 - timestampNum);
  if (!Number.isFinite(timeDiff) || timeDiff > 300) return false;

  const signedPayload = `${timestamp}.${rawBody}`;
  const expectedSignature = crypto
    .createHmac("sha256", webhookSecret.trim())
    .update(signedPayload, "utf8")
    .digest("hex");

  const expBuf = Buffer.from(expectedSignature, "hex");
  let matched = false;

  for (const sig of v1Signatures) {
    try {
      const sigBuf = Buffer.from(sig, "hex");
      if (sigBuf.length === expBuf.length && sigBuf.length > 0) {
        if (crypto.timingSafeEqual(sigBuf, expBuf)) {
          matched = true;
        }
      } else {
        crypto.timingSafeEqual(expBuf, expBuf);
      }
    } catch {
      // ignore invalid hex format on candidate signature
    }
  }

  return matched;
}
