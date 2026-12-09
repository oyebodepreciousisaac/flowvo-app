import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, createSession, generateSlug } from "@/lib/auth";
import { strongPasswordSchema } from "@/lib/password";
import { rateLimit, getClientIp, isSameOrigin, getCanonicalOrigin } from "@/lib/security";
import { getCategoryConfig, getStarterPackConfig } from "@/lib/business-presets";
import { businessPhoneSchema } from "@/lib/phone";
import { sendEmail } from "@/lib/email";
import { buildWelcomeEmail } from "@/lib/email-templates/onboarding-nudge";

// 3 registrations per IP per hour — prevents mass account creation
const REGISTER_LIMIT = 3;
const REGISTER_WINDOW_MS = 60 * 60 * 1000;

const ACQUISITION_SOURCES = [
  "Instagram",
  "Facebook",
  "LinkedIn",
  "TikTok",
  "WhatsApp",
  "Google Search",
  "Referral",
  "Direct Outreach",
  "Other",
] as const;

const registerSchema = z
  .object({
    businessName: z.string().min(1, "Business name is required").max(100, "Business name must be 100 characters or fewer"),
    email: z.string().email("Invalid email address"),
    phone: businessPhoneSchema,
    businessCategory: z.enum(["GENERAL", "CUSTOM_ORDERS", "FREELANCE", "TRADES"]).optional().default("GENERAL"),
    starterPack: z.string().max(40).optional().nullable(),
    acquisitionSource: z.enum(ACQUISITION_SOURCES).optional().nullable(),
    password: strongPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const ip = getClientIp(request);
  const { allowed, retryAfterMs } = rateLimit(`register:${ip}`, REGISTER_LIMIT, REGISTER_WINDOW_MS);
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    );
  }

  try {
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const {
      businessName,
      email,
      phone,
      password,
      businessCategory,
      starterPack,
      acquisitionSource,
    } = parsed.data;
    const normalizedPhone = phone.trim();
    const packConfig = getStarterPackConfig(starterPack);
    const categoryConfig = getCategoryConfig(packConfig?.category || businessCategory);
    const initialWorkLabel = packConfig?.workLabel || categoryConfig.defaultWorkLabel;
    const initialBillingMode = packConfig?.defaultBillingMode || categoryConfig.defaultBillingMode;
    const initialPresets = packConfig?.presets || categoryConfig.starterPresets;

    const existingUser = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: "An account with that email already exists." },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);
    const slug = generateSlug(businessName);

    const { business, user } = await prisma.$transaction(async (tx) => {
      const business = await tx.business.create({
        data: {
          name: businessName,
          slug,
          email: email.toLowerCase(),
          phone: normalizedPhone,
          notificationPhone: normalizedPhone,
          country: "NG",
          currency: "NGN",
          paymentGateway: "PAYSTACK",
          paymentsEnabled: false,
          businessCategory: categoryConfig.key,
          workLabel: initialWorkLabel,
          defaultBillingMode: initialBillingMode,
          servicePresets: JSON.stringify(initialPresets),
          acquisitionSource: acquisitionSource || null,
        },
      });

      const user = await tx.user.create({
        data: {
          email: email.toLowerCase(),
          passwordHash,
          name: businessName,
          businessId: business.id,
        },
      });

      return { business, user };
    });

    await createSession(user.id);

    // Day 0 Welcome email (non-blocking, best-effort)
    const origin = getCanonicalOrigin(request.nextUrl.origin);
    const welcome = buildWelcomeEmail({
      businessName: business.name,
      origin,
      enquiryUrl: `${origin}/enquiry/${business.slug}`,
    });
    void sendEmail({
      to: business.email,
      fromName: "Settlevo",
      subject: welcome.subject,
      html: welcome.html,
      text: welcome.text,
    }).then((result) => {
      if (!result.success) {
        console.error(
          `[register] Welcome email delivery failed for ${business.email}: ${result.error || "Unknown error"}`
        );
      }
    });

    return NextResponse.json({ ok: true, userId: user.id }, { status: 201 });
  } catch (err) {
    console.error("[register]", err);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
