import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { decryptField } from "@/lib/security";
import { parseServicePresets } from "@/lib/business-presets";

export type SettingsSectionSlug =
  | "profile"
  | "catalog"
  | "payments"
  | "booking"
  | "automation"
  | "security";

export interface SettingsSectionMeta {
  slug: SettingsSectionSlug;
  title: string;
  shortTitle: string;
  description: string;
}

export const SETTINGS_SECTIONS: SettingsSectionMeta[] = [
  {
    slug: "profile",
    title: "Business Logo, Identity & Type",
    shortTitle: "Business Profile",
    description: "Manage your logo, business details, category, and custom work label.",
  },
  {
    slug: "catalog",
    title: "Saved Price List & Catalog",
    shortTitle: "Service Catalog",
    description: "Reusable items & prices for 1-tap quotes and direct invoices.",
  },
  {
    slug: "payments",
    title: "Bank Account & Payments",
    shortTitle: "Bank & Payments",
    description: "Country, currency, direct bank transfer, Paystack & Stripe setup.",
  },
  {
    slug: "booking",
    title: "Public Request Link & URL",
    shortTitle: "Request Link",
    description: "Shareable enquiry page link and custom booking slug.",
  },
  {
    slug: "automation",
    title: "Follow-Ups & Google Reviews",
    shortTitle: "Follow-Ups & Reviews",
    description: "Automatic quote reminders, review delays, and Google review link.",
  },
  {
    slug: "security",
    title: "Password & Account",
    shortTitle: "Password & Security",
    description: "Update your login password and manage account preferences.",
  },
];

export async function getSettingsContext() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const business = await prisma.business.findUnique({
    where: { id: session.user.businessId },
  });

  if (!business) {
    redirect("/login");
  }

  const hdrs = await headers();
  const host = hdrs.get("x-forwarded-host") || hdrs.get("host");
  const proto = hdrs.get("x-forwarded-proto") || "https";
  const appOrigin = host ? `${proto}://${host}` : process.env.NEXTAUTH_URL || "";

  const decryptedPaymentDetails = decryptField(business.paymentDetails);
  const presets = parseServicePresets(business.servicePresets, business.businessCategory);

  return {
    appOrigin,
    userEmail: session.user.email,
    initialBusiness: {
      name: business.name,
      slug: business.slug,
      email: business.email,
      phone: business.phone,
      address: business.address,
      country: business.country,
      currency: business.currency,
      paymentGateway: business.paymentGateway,
      paystackPublicKey: business.paystackPublicKey,
      hasPaystackSecret: !!business.paystackSecretKey,
      stripePublishableKey: business.stripePublishableKey,
      hasStripeSecret: !!business.stripeSecretKey,
      paymentsEnabled: business.paymentsEnabled,
      paymentDetails: decryptedPaymentDetails,
      googleReviewUrl: business.googleReviewUrl,
      quoteFollowUpDelayDays: business.quoteFollowUpDelayDays,
      reviewReminderDelayDays: business.reviewReminderDelayDays,
      paystackSubaccountCode: business.paystackSubaccountCode,
      bankName: business.bankName,
      bankCode: business.bankCode,
      bankAccountNumber: business.bankAccountNumber,
      bankAccountName: business.bankAccountName,
      logoUrl: business.logoUrl,
      notificationPhone: business.notificationPhone,
      businessCategory: business.businessCategory,
      workLabel: business.workLabel,
      defaultBillingMode: business.defaultBillingMode,
      defaultDepositPercent: business.defaultDepositPercent,
      servicePresets: business.servicePresets,
    },
    summaries: {
      profile: `${business.name} · ${business.logoUrl ? "Logo active" : "Add logo"}`,
      catalog: `${presets.length} saved ${presets.length === 1 ? "item" : "items"}`,
      payments: `${(business.currency || "NGN").toUpperCase()} · ${
        business.bankAccountNumber
          ? `${business.bankName || "Bank"} (••••${business.bankAccountNumber.slice(-4)})`
          : business.paymentsEnabled
          ? `${business.paymentGateway} active`
          : "Add bank details"
      }`,
      booking: `/enquiry/${business.slug}`,
      automation: `${business.quoteFollowUpDelayDays ?? 3}d quote reminder · ${
        business.reviewReminderDelayDays ?? 4
      }d review`,
      security: `${session.user.email} · Password & guide`,
    },
  };
}
