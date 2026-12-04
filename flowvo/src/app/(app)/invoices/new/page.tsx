import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseServicePresets } from "@/lib/business-presets";
import { DirectInvoiceEditor } from "./DirectInvoiceEditor";
import { ArrowLeft } from "lucide-react";

export const metadata: Metadata = { title: "Direct Invoice — Settlevo" };

interface PageProps {
  searchParams: Promise<{ leadId?: string }>;
}

export default async function NewDirectInvoicePage({ searchParams }: PageProps) {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const { leadId } = await searchParams;

  const [business, lead] = await Promise.all([
    prisma.business.findUnique({
      where: { id: session.user.businessId },
      select: {
        currency: true,
        businessCategory: true,
        servicePresets: true,
      },
    }),
    leadId
      ? prisma.lead.findFirst({
          where: { id: leadId, businessId: session.user.businessId },
          select: { id: true, customerName: true, email: true, serviceType: true },
        })
      : Promise.resolve(null),
  ]);

  const presets = parseServicePresets(business?.servicePresets, business?.businessCategory);

  return (
    <div className="space-y-6 max-w-[var(--container-narrow)]">
      <div>
        <Link
          href="/invoices"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Invoices</span>
        </Link>
      </div>

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text)]">
          Create Direct Invoice
        </h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Bill a customer directly for an agreed order or completed service without creating a quote first.
        </p>
      </div>

      <DirectInvoiceEditor
        currency={business?.currency || "NGN"}
        presets={presets}
        initialLead={lead}
      />
    </div>
  );
}

