import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { decryptField } from "@/lib/security";
import { BusinessProfileForm } from "./BusinessProfileForm";
import { SecurityAccordion } from "./SecurityAccordion";

export const metadata: Metadata = { title: "Settings — Settlevo" };

export default async function SettingsPage() {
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text)]">Settings</h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Tap any section below to set up your business details, saved price list, payments, and reminders.
        </p>
      </div>

      <div className="max-w-[var(--container-narrow)] flex flex-col gap-4">
        <BusinessProfileForm
          appOrigin={appOrigin}
          initialBusiness={{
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
            paymentDetails: decryptField(business.paymentDetails),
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
          }}
        />

        <SecurityAccordion />
      </div>
    </div>
  );
}
