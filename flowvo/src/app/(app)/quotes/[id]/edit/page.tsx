import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizeBillingMode, parseServicePresets, type BillingMode } from "@/lib/business-presets";
import { QuoteEditor } from "../../new/QuoteEditor";
import { ArrowLeft } from "lucide-react";

export const metadata: Metadata = { title: "Edit Quote Draft — Settlevo" };

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function EditQuotePage({ params }: PageProps) {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const { id } = await params;

  const quote = await prisma.quote.findFirst({
    where: {
      id,
      businessId: session.user.businessId,
    },
    include: {
      lead: true,
      business: {
        select: {
          currency: true,
          businessCategory: true,
          defaultBillingMode: true,
          servicePresets: true,
        },
      },
    },
  });

  if (!quote) {
    notFound();
  }

  if (quote.status !== "DRAFT") {
    redirect(`/quotes/${quote.id}`);
  }

  let parsedItems = [];
  try {
    parsedItems = JSON.parse(quote.lineItems);
  } catch {
    parsedItems = [];
  }

  const presets = parseServicePresets(quote.business.servicePresets, quote.business.businessCategory);
  const billingMode: BillingMode = normalizeBillingMode(quote.billingMode);

  return (
    <div className="space-y-6 max-w-[var(--container-narrow)]">
      <div>
        <Link
          href={`/quotes/${quote.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Quote</span>
        </Link>
      </div>

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text)]">
          Edit Draft Quote
        </h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Adjust line items, discounts, taxes, delivery fee, or billing mode before sending.
        </p>
      </div>

      <QuoteEditor
        lead={{
          id: quote.lead.id,
          customerName: quote.lead.customerName,
          email: quote.lead.email,
          phone: quote.lead.phone,
          serviceType: quote.lead.serviceType,
        }}
        currency={quote.currency || quote.business.currency}
        presets={presets}
        defaultBillingMode={billingMode}
        defaultDepositPercent={quote.depositPercent}
        initialQuote={{
          id: quote.id,
          currency: quote.currency || quote.business.currency,
          lineItems: parsedItems,
          discountPence: quote.discountPence,
          taxRateBps: quote.taxRateBps,
          deliveryFeePence: quote.deliveryFeePence,
          notes: quote.notes,
          billingMode,
          depositPercent: quote.depositPercent,
        }}
      />
    </div>
  );
}

