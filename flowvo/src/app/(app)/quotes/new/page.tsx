import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { QuoteEditor, type InitialQuoteEditData } from "./QuoteEditor";
import { normalizeBillingMode, parseServicePresets, type BillingMode } from "@/lib/business-presets";
import { NewLeadModal } from "@/app/(app)/leads/NewLeadModal";
import { ArrowLeft, UserCheck } from "lucide-react";

export const metadata: Metadata = { title: "New Quote — Settlevo" };

interface PageProps {
  searchParams: Promise<{ leadId?: string; duplicate?: string }>;
}

export default async function NewQuotePage({ searchParams }: PageProps) {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const { leadId, duplicate } = await searchParams;
  const businessId = session.user.businessId;

  let lead = null;
  let duplicatedInitialQuote: InitialQuoteEditData | undefined = undefined;

  if (duplicate) {
    const dupQuote = await prisma.quote.findFirst({
      where: { id: duplicate, businessId },
      include: { lead: true },
    });
    if (dupQuote) {
      lead = dupQuote.lead;
      let parsedItems: InitialQuoteEditData["lineItems"] = [];
      try {
        const raw = JSON.parse(dupQuote.lineItems);
        if (Array.isArray(raw)) {
          parsedItems = raw.map((it, idx) => ({
            id: String(it.id || `dup-${idx + 1}`),
            description: String(it.description || ""),
            quantity: Number(it.quantity || 1),
            unitPricePence: Number(it.unitPricePence || 0),
            lineTotalPence: Number(it.lineTotalPence || 0),
          }));
        }
      } catch {
        parsedItems = [];
      }
      duplicatedInitialQuote = {
        id: "",
        currency: dupQuote.currency,
        lineItems: parsedItems,
        discountPence: dupQuote.discountPence,
        taxRateBps: dupQuote.taxRateBps,
        deliveryFeePence: dupQuote.deliveryFeePence,
        notes: dupQuote.notes,
        billingMode: normalizeBillingMode(dupQuote.billingMode),
        depositPercent: dupQuote.depositPercent,
      };
    }
  }

  if (leadId) {
    lead = await prisma.lead.findFirst({
      where: {
        id: leadId,
        businessId,
      },
    });
  }

  const business = await prisma.business.findUnique({
    where: { id: session.user.businessId },
    select: {
      currency: true,
      businessCategory: true,
      defaultBillingMode: true,
      defaultDepositPercent: true,
      servicePresets: true,
    },
  });
  const businessCurrency = business?.currency || "NGN";
  const presets = parseServicePresets(business?.servicePresets, business?.businessCategory);
  const defaultBillingMode: BillingMode = normalizeBillingMode(business?.defaultBillingMode);

  // If no lead found by param, fetch recent leads to offer selection
  const availableLeads = !lead
    ? await prisma.lead.findMany({
        where: { businessId: session.user.businessId },
        orderBy: { createdAt: "desc" },
        take: 15,
      })
    : [];

  return (
    <div className="space-y-6 max-w-[var(--container-narrow)]">
      {/* Back button */}
      <div>
        <Link
          href={leadId ? `/leads/${leadId}` : "/quotes"}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{leadId ? "Back to Request" : "Back to Quotes"}</span>
        </Link>
      </div>

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text)]">
          {duplicatedInitialQuote ? "Duplicate Quote" : "Create New Quote"}
        </h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          {duplicatedInitialQuote
            ? "Pre-filled from your previous quote — adjust items or terms and save."
            : "Build an itemized quote using your saved catalog items, optional fees, and payment timing."}
        </p>
      </div>

      {lead ? (
        <QuoteEditor
          lead={{
            id: lead.id,
            customerName: lead.customerName,
            email: lead.email,
            phone: lead.phone,
            serviceType: lead.serviceType,
          }}
          currency={businessCurrency}
          presets={presets}
          defaultBillingMode={defaultBillingMode}
          defaultDepositPercent={business?.defaultDepositPercent}
          initialQuote={duplicatedInitialQuote}
        />
      ) : (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-6 shadow-[var(--shadow-card)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--color-text)]">
              Select a customer request to quote:
            </h2>
            <NewLeadModal triggerLabel="Add Customer Manually" redirectOnSuccess={false} />
          </div>
          {availableLeads.length === 0 ? (
            <div className="text-center py-8 space-y-3">
              <p className="text-xs text-[var(--color-text-muted)]">
                You have no customer requests yet. Add a customer above or share your request link.
              </p>
              <Link
                href="/leads"
                className="inline-flex px-4 py-2 bg-[var(--color-primary)] text-white text-xs font-semibold rounded-[var(--radius-md)]"
              >
                Go to Requests
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-border)]">
              {availableLeads.map((l) => (
                <div
                  key={l.id}
                  className="py-3 flex items-center justify-between gap-4"
                >
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--color-text)]">
                      {l.customerName}
                    </h3>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {l.serviceType} · {l.email}
                    </p>
                  </div>
                  <Link
                    href={`/quotes/new?leadId=${l.id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-md)] bg-[var(--color-primary-subtle)] text-[var(--color-primary)] hover:bg-[#d6ece7] transition-colors"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Create quote</span>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
