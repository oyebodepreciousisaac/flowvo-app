import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type {
  ReportInputInvoice,
  ReportInputJob,
  ReportInputLead,
  ReportInputQuote,
} from "@/lib/business-reports";
import { ReportsClient } from "./ReportsClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reports — Settlevo",
  description:
    "Weekly, monthly, quarterly, yearly, and custom date business revenue, requests, and payment breakdowns.",
};

export default async function ReportsPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const businessId = session.user.businessId;
  const business = session.user.business;
  const targetCurrency = (business?.currency || "NGN").toUpperCase();
  const businessName = business?.name || "Your Business";
  const workLabel = business?.workLabel || "Orders & Jobs";

  const [leads, quotes, jobs, invoices] = await Promise.all([
    prisma.lead.findMany({
      where: { businessId },
      orderBy: { createdAt: "desc" },
      take: 5000,
      select: { id: true, serviceType: true, createdAt: true },
    }),
    prisma.quote.findMany({
      where: { businessId },
      orderBy: { createdAt: "desc" },
      take: 5000,
      select: {
        id: true,
        total: true,
        currency: true,
        status: true,
        sentAt: true,
        acceptedAt: true,
        createdAt: true,
      },
    }),
    prisma.job.findMany({
      where: { businessId },
      orderBy: { createdAt: "desc" },
      take: 5000,
      select: { id: true, status: true, completedAt: true, createdAt: true },
    }),
    prisma.invoice.findMany({
      where: { businessId },
      orderBy: { createdAt: "desc" },
      take: 5000,
      select: {
        id: true,
        invoiceNumber: true,
        customerName: true,
        customerEmail: true,
        lineItems: true,
        total: true,
        currency: true,
        paymentPhase: true,
        status: true,
        paymentReference: true,
        gatewayPaymentId: true,
        paidAt: true,
        createdAt: true,
      },
    }),
  ]);

  const now = new Date();
  const serializedLeads: ReportInputLead[] = leads.map((lead) => ({
    id: lead.id,
    serviceType: lead.serviceType,
    createdAt: lead.createdAt.toISOString(),
  }));
  const serializedQuotes: ReportInputQuote[] = quotes.map((quote) => ({
    id: quote.id,
    total: quote.total,
    currency: quote.currency,
    status: quote.status,
    sentAt: quote.sentAt ? quote.sentAt.toISOString() : null,
    acceptedAt: quote.acceptedAt ? quote.acceptedAt.toISOString() : null,
    createdAt: quote.createdAt.toISOString(),
  }));
  const serializedJobs: ReportInputJob[] = jobs.map((job) => ({
    id: job.id,
    status: job.status,
    completedAt: job.completedAt ? job.completedAt.toISOString() : null,
    createdAt: job.createdAt.toISOString(),
  }));
  const serializedInvoices: ReportInputInvoice[] = invoices.map((inv) => ({
    id: inv.id,
    invoiceNumber: inv.invoiceNumber,
    customerName: inv.customerName,
    customerEmail: inv.customerEmail,
    lineItems: inv.lineItems,
    total: inv.total,
    currency: inv.currency,
    paymentPhase: inv.paymentPhase,
    status: inv.status,
    paymentReference: inv.paymentReference,
    gatewayPaymentId: inv.gatewayPaymentId,
    paidAt: inv.paidAt ? inv.paidAt.toISOString() : null,
    createdAt: inv.createdAt.toISOString(),
  }));

  return (
    <ReportsClient
      targetCurrency={targetCurrency}
      businessName={businessName}
      workLabel={workLabel}
      initialNowIso={now.toISOString()}
      leads={serializedLeads}
      quotes={serializedQuotes}
      jobs={serializedJobs}
      invoices={serializedInvoices}
    />
  );
}
