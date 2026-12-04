import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isSameOrigin, encryptField, decryptField, isSafeLogoUrl } from "@/lib/security";
import { isValidGoogleReviewUrl } from "@/lib/review";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";

const profileSchema = z.object({
  name: z.string().min(2, "Business name must be at least 2 characters").max(100),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, "Only lowercase letters, numbers, and hyphens allowed")
    .min(2)
    .max(60)
    .optional(),
  email: z.string().email("A valid business email is required"),
  phone: z.string().max(40).optional().nullable(),
  address: z.string().max(300).optional().nullable(),
  country: z.string().max(10).optional(),
  currency: z
    .string()
    .max(6)
    .optional()
    .refine((val) => !val || Boolean(SUPPORTED_CURRENCIES[val.toUpperCase()]), "Unsupported currency"),
  paymentGateway: z.enum(["MANUAL", "PAYSTACK", "STRIPE"]).optional(),
  paystackPublicKey: z.string().max(200).optional().nullable(),
  paystackSecretKey: z.string().max(200).optional().nullable(),
  stripePublishableKey: z.string().max(200).optional().nullable(),
  stripeSecretKey: z.string().max(200).optional().nullable(),
  paymentsEnabled: z.boolean().optional(),
  paymentDetails: z.string().max(2000).optional().nullable(),
  quoteFollowUpDelayDays: z.coerce.number().int().min(1, "Must be at least 1 day").max(7, "Must be at most 7 days").optional(),
  reviewReminderDelayDays: z.coerce.number().int().min(1, "Must be at least 1 day").max(7, "Must be at most 7 days").optional(),
  logoUrl: z
    .string()
    .max(3000000)
    .optional()
    .nullable()
    .refine((val) => isSafeLogoUrl(val), "Logo must be a valid PNG/JPEG/WebP image or HTTPS URL (SVG blocked)."),
  notificationPhone: z.string().max(50).optional().nullable(),
  bankName: z.string().max(100).optional().nullable(),
  bankCode: z.string().max(50).optional().nullable(),
  bankAccountNumber: z.string().max(50).optional().nullable(),
  bankAccountName: z.string().max(100).optional().nullable(),
  businessCategory: z.enum(["GENERAL", "CUSTOM_ORDERS", "FREELANCE", "TRADES"]).optional(),
  workLabel: z.string().trim().min(2).max(40).optional(),
  defaultBillingMode: z.enum(["ON_ACCEPT", "ON_COMPLETE", "SPLIT"]).optional(),
  defaultDepositPercent: z.coerce.number().int().min(1, "Deposit % must be at least 1%").max(99, "Deposit % must be under 100%").optional().nullable(),
  servicePresets: z
    .array(
      z.object({
        id: z.string().max(80),
        label: z.string().trim().min(1).max(60),
        description: z.string().trim().min(1).max(200),
        unitPricePence: z.number().int().min(0),
      })
    )
    .max(50)
    .optional(),
  googleReviewUrl: z
    .string()
    .max(500)
    .optional()
    .nullable()
    .refine(
      (val) => !val || val.trim() === "" || isValidGoogleReviewUrl(val),
      "Must be a valid Google review link (e.g. https://g.page/r/... or https://maps.app.goo.gl/...)"
    ),
});

export async function PATCH(request: NextRequest) {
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

  const result = profileSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { error: "Validation failed", fields: result.error.flatten().fieldErrors },
      { status: 422 }
    );
  }

  const currentBusiness = await prisma.business.findUnique({
    where: { id: session.user.businessId },
  });

  if (result.data.slug && result.data.slug !== currentBusiness?.slug) {
    const slugTaken = await prisma.business.findUnique({
      where: { slug: result.data.slug },
      select: { id: true },
    });
    if (slugTaken) {
      return NextResponse.json(
        { error: "This booking URL slug is already in use.", fields: { slug: ["This booking URL is already taken."] } },
        { status: 409 }
      );
    }
  }

  const encryptedPaymentDetails =
    result.data.paymentDetails !== undefined
      ? result.data.paymentDetails
        ? encryptField(result.data.paymentDetails)
        : null
      : currentBusiness?.paymentDetails;

  // Encrypt gateway secret keys if provided, or preserve existing if not altered
  let paystackSecretKey = currentBusiness?.paystackSecretKey;
  if (result.data.paystackSecretKey !== undefined) {
    paystackSecretKey = result.data.paystackSecretKey
      ? encryptField(result.data.paystackSecretKey)
      : null;
  }

  let stripeSecretKey = currentBusiness?.stripeSecretKey;
  if (result.data.stripeSecretKey !== undefined) {
    stripeSecretKey = result.data.stripeSecretKey
      ? encryptField(result.data.stripeSecretKey)
      : null;
  }

  const updated = await prisma.business.update({
    where: { id: session.user.businessId },
    data: {
      name: result.data.name,
      ...(result.data.slug ? { slug: result.data.slug } : {}),
      email: result.data.email,
      phone: result.data.phone !== undefined ? (result.data.phone ?? null) : currentBusiness?.phone,
      address: result.data.address !== undefined ? (result.data.address ?? null) : currentBusiness?.address,
      country: result.data.country ?? currentBusiness?.country ?? "NG",
      currency: result.data.currency ?? currentBusiness?.currency ?? "NGN",
      paymentGateway: result.data.paymentGateway ?? currentBusiness?.paymentGateway ?? "MANUAL",
      paystackPublicKey:
        result.data.paystackPublicKey !== undefined
          ? (result.data.paystackPublicKey ?? null)
          : currentBusiness?.paystackPublicKey,
      paystackSecretKey,
      stripePublishableKey:
        result.data.stripePublishableKey !== undefined
          ? (result.data.stripePublishableKey ?? null)
          : currentBusiness?.stripePublishableKey,
      stripeSecretKey,
      paymentsEnabled: result.data.paymentsEnabled ?? currentBusiness?.paymentsEnabled ?? false,
      paymentDetails: encryptedPaymentDetails,
      quoteFollowUpDelayDays: result.data.quoteFollowUpDelayDays ?? currentBusiness?.quoteFollowUpDelayDays ?? 3,
      reviewReminderDelayDays: result.data.reviewReminderDelayDays ?? currentBusiness?.reviewReminderDelayDays ?? 4,
      googleReviewUrl:
        result.data.googleReviewUrl !== undefined
          ? (result.data.googleReviewUrl ? result.data.googleReviewUrl.trim() : null)
          : currentBusiness?.googleReviewUrl,
      logoUrl: result.data.logoUrl !== undefined ? (result.data.logoUrl?.trim() || null) : currentBusiness?.logoUrl,
      notificationPhone: result.data.notificationPhone !== undefined ? (result.data.notificationPhone?.trim() || null) : currentBusiness?.notificationPhone,
      bankName: result.data.bankName !== undefined ? (result.data.bankName?.trim() || null) : currentBusiness?.bankName,
      bankCode: result.data.bankCode !== undefined ? (result.data.bankCode?.trim() || null) : currentBusiness?.bankCode,
      bankAccountNumber: result.data.bankAccountNumber !== undefined ? (result.data.bankAccountNumber?.trim() || null) : currentBusiness?.bankAccountNumber,
      bankAccountName: result.data.bankAccountName !== undefined ? (result.data.bankAccountName?.trim() || null) : currentBusiness?.bankAccountName,
      businessCategory: result.data.businessCategory ?? currentBusiness?.businessCategory ?? "GENERAL",
      workLabel: result.data.workLabel ?? currentBusiness?.workLabel ?? "Orders & Jobs",
      defaultBillingMode: result.data.defaultBillingMode ?? currentBusiness?.defaultBillingMode ?? "ON_COMPLETE",
      defaultDepositPercent:
        result.data.defaultDepositPercent !== undefined
          ? result.data.defaultDepositPercent
          : currentBusiness?.defaultDepositPercent ?? null,
      servicePresets:
        result.data.servicePresets !== undefined
          ? JSON.stringify(result.data.servicePresets)
          : currentBusiness?.servicePresets,
    },
  });

  return NextResponse.json({
    ok: true,
    business: {
      ...updated,
      paystackSecretKey: updated.paystackSecretKey ? "••••••••" : null,
      stripeSecretKey: updated.stripeSecretKey ? "••••••••" : null,
      hasPaystackSecret: !!updated.paystackSecretKey,
      hasStripeSecret: !!updated.stripeSecretKey,
      paymentDetails: decryptField(updated.paymentDetails),
    },
  });
}
