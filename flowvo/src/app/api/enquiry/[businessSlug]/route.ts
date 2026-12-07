import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { leadAcknowledgementHtml, leadAcknowledgementText } from "@/lib/email-templates/lead-ack";
import { escapeHtml, rateLimit, getClientIp } from "@/lib/security";
import { hasUsableEmail } from "@/lib/invoice-format";
import { sendPushNotificationToBusiness } from "@/lib/web-push";

// ─── Rate limit: max 3 submissions per IP per hour per business
const RATE_LIMIT_MAX = 3;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour

// ─── Validation schema
const enquirySchema = z.object({
  firstName:   z.string().min(1, "First name is required").max(80),
  lastName:    z.string().min(1, "Last name is required").max(80),
  phone:       z.string().min(6, "Phone number is required").max(30),
  email:       z
    .string()
    .trim()
    .optional()
    .default("")
    .refine(
      (val) => val === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
      "Please enter a valid email address"
    ),
  serviceType: z.string().min(1, "Service type is required").max(120),
  description: z.string().min(10, "Please give a brief description (at least 10 characters)").max(2000),
  source:      z.string().max(80).optional(),
  turnstileToken: z.string().optional(),
  // Honeypot field — bots fill this, humans cannot see it
  website:     z.string().optional(),
});

// ─── POST /api/enquiry/[businessSlug]
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ businessSlug: string }> }
) {
  const { businessSlug } = await context.params;
  const ip = getClientIp(request);

  const { allowed } = rateLimit(`enquiry:${ip}:${businessSlug}`, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS);
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many submissions. Please try again in an hour." },
      { status: 429 }
    );
  }

  // Find business
  const business = await prisma.business.findUnique({
    where: { slug: businessSlug },
  });

  if (!business) {
    return NextResponse.json({ error: "Business not found." }, { status: 404 });
  }

  // Parse body
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  // Validate
  const result = enquirySchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { error: "Validation failed.", fields: result.error.flatten().fieldErrors },
      { status: 422 }
    );
  }

  // Honeypot check: reject bot submissions silently
  if (result.data.website && result.data.website.trim().length > 0) {
    return NextResponse.json({ ok: true, leadId: "suppressed" }, { status: 201 });
  }

  // Verify Turnstile if secret is configured
  if (process.env.TURNSTILE_SECRET_KEY) {
    const token = result.data.turnstileToken;
    if (!token) {
      return NextResponse.json(
        { error: "Security check failed. Please refresh and try again." },
        { status: 400 }
      );
    }
    try {
      const verifyRes = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          secret: process.env.TURNSTILE_SECRET_KEY,
          response: token,
          remoteip: ip,
        }),
        signal: AbortSignal.timeout(8_000),
      });
      const outcome = await verifyRes.json();
      if (!verifyRes.ok || !outcome.success) {
        return NextResponse.json(
          { error: "Security check failed. Please refresh and try again." },
          { status: 400 }
        );
      }
    } catch {
      return NextResponse.json(
        { error: "Unable to verify security check right now. Please try again." },
        { status: 503 }
      );
    }
  }

  const { firstName, lastName, phone, email, serviceType, description, source } = result.data;
  const customerName = `${firstName} ${lastName}`.trim();

  // Create Lead
  const lead = await prisma.lead.create({
    data: {
      businessId:   business.id,
      customerName,
      phone,
      email,
      serviceType,
      description,
      source:       source ?? null,
      status:       "NEW",
    },
  });

  // Log lead.created
  await prisma.activityLog.create({
    data: {
      businessId: business.id,
      leadId:     lead.id,
      entityType: "lead",
      entityId:   lead.id,
      eventType:  "lead.created",
      status:     "SUCCESS",
      detail:     `New request from ${customerName} (${serviceType})`,
    },
  });

  const customerHasEmail = hasUsableEmail(email);

  // Notify business owner via email & background Web Push
  const safeCustomerName = escapeHtml(customerName);
  const safeServiceType = escapeHtml(serviceType);
  const safeDescription = escapeHtml(description);
  const safePhone = escapeHtml(phone);
  const safeEmail = customerHasEmail ? escapeHtml(email) : "Not provided";

  void sendEmail({
    to: business.email,
    ...(customerHasEmail ? { replyTo: email } : {}),
    fromName: "Settlevo",
    subject: `New customer request from ${customerName} — ${serviceType}`,
    html: `<p><strong>${safeCustomerName}</strong> sent a new request on Settlevo for <strong>${safeServiceType}</strong>.</p><p>${safeDescription}</p><p>Phone: ${safePhone}<br/>Email: ${safeEmail}</p>`,
    text: `${customerName} sent a new request for ${serviceType}: ${description} (Phone: ${phone}, Email: ${customerHasEmail ? email : "Not provided"})`,
  }).catch(() => {});

  void sendPushNotificationToBusiness(business.id, {
    title: `New Request: ${customerName}`,
    body: serviceType,
    url: `/leads/${lead.id}`,
    tag: `lead-${lead.id}`,
  });

  if (customerHasEmail) {
    // Send acknowledgement email
    const emailResult = await sendEmail({
      to:       email,
      replyTo:  business.email,
      subject:  `We've received your enquiry — ${business.name}`,
      html:     leadAcknowledgementHtml({ firstName, businessName: business.name, serviceType }),
      text:     leadAcknowledgementText({ firstName, businessName: business.name, serviceType }),
    });

    // Log email result
    await prisma.activityLog.create({
      data: {
        businessId: business.id,
        leadId:     lead.id,
        entityType: "lead",
        entityId:   lead.id,
        eventType:  emailResult.success ? "ack.sent" : "ack.failed",
        status:     emailResult.success ? "SUCCESS" : "FAILURE",
        detail:     emailResult.success ? null : emailResult.error,
      },
    });
  }

  return NextResponse.json({ ok: true, leadId: lead.id }, { status: 201 });
}
