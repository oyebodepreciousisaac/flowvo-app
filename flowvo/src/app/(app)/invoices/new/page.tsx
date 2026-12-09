import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseServicePresets } from "@/lib/business-presets";
import { DirectInvoiceEditor, type RecentCustomerOption, type DuplicateInvoicePrefill } from "./DirectInvoiceEditor";
import { ArrowLeft } from "lucide-react";

export const metadata: Metadata = { title: "Direct Invoice — Settlevo" };

interface PageProps {
  searchParams: Promise<{ leadId?: string; duplicate?: string }>;
}

export default async function NewDirectInvoicePage({ searchParams }: PageProps) {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const { leadId, duplicate } = await searchParams;
  const businessId = session.user.businessId;

  const [business, lead, duplicateSource, recentLeads, recentInvoices] = await Promise.all([
    prisma.business.findUnique({
      where: { id: businessId },
      select: {
        currency: true,
        businessCategory: true,
        servicePresets: true,
      },
    }),
    leadId
      ? prisma.lead.findFirst({
          where: { id: leadId, businessId },
          select: { id: true, customerName: true, email: true, serviceType: true },
        })
      : Promise.resolve(null),
    duplicate
      ? prisma.invoice.findFirst({
          where: { id: duplicate, businessId },
          select: {
            customerName: true,
            customerEmail: true,
            currency: true,
            lineItems: true,
            discountPence: true,
            taxRateBps: true,
            deliveryFeePence: true,
            notes: true,
          },
        })
      : Promise.resolve(null),
    prisma.lead.findMany({
      where: { businessId },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: { customerName: true, email: true },
    }),
    prisma.invoice.findMany({
      where: { businessId },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: { customerName: true, customerEmail: true },
    }),
  ]);

  const seenCustomers = new Set<string>();
  const recentCustomers: RecentCustomerOption[] = [];
  for (const row of [...recentInvoices, ...recentLeads]) {
    const cleanName = row.customerName?.trim();
    if (!cleanName) continue;
    const rawEmail = "customerEmail" in row ? row.customerEmail : row.email;
    const cleanEmail = rawEmail?.trim() || "";
    const dedupeKey = `${cleanName.toLowerCase()}::${cleanEmail.toLowerCase()}`;
    if (seenCustomers.has(dedupeKey)) continue;
    seenCustomers.add(dedupeKey);
    recentCustomers.push({
      customerName: cleanName,
      customerEmail: cleanEmail,
    });
    if (recentCustomers.length >= 15) break;
  }

  let initialDuplicate: DuplicateInvoicePrefill | null = null;
  if (duplicateSource) {
    let parsedItems: Array<{ description: string; quantity: number; unitPricePence: number }> = [];
    try {
      const raw = JSON.parse(duplicateSource.lineItems);
      if (Array.isArray(raw)) {
        parsedItems = raw.map((item) => ({
          description: String(item.description || ""),
          quantity: Number(item.quantity || 1),
          unitPricePence: Number(item.unitPricePence || 0),
        }));
      }
    } catch {
      parsedItems = [];
    }
    initialDuplicate = {
      customerName: duplicateSource.customerName,
      customerEmail: duplicateSource.customerEmail,
      currency: duplicateSource.currency,
      lineItems: parsedItems,
      discountPence: duplicateSource.discountPence,
      taxRateBps: duplicateSource.taxRateBps,
      deliveryFeePence: duplicateSource.deliveryFeePence,
      notes: duplicateSource.notes,
    };
  }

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
          {initialDuplicate ? "Bill Customer Again" : "Create Direct Invoice"}
        </h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          {initialDuplicate
            ? "Pre-filled from your previous invoice — adjust any item or customer and save."
            : "Bill a customer directly for an agreed order or completed service without creating a quote first."}
        </p>
      </div>

      <DirectInvoiceEditor
        currency={business?.currency || "NGN"}
        presets={presets}
        initialLead={lead}
        recentCustomers={recentCustomers}
        initialDuplicate={initialDuplicate}
      />
    </div>
  );
}
