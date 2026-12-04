import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildBusinessReport } from "@/lib/business-reports";
import { ReportsClient } from "./ReportsClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reports — Settlevo",
  description: "Weekly and monthly business revenue, requests, and payment breakdowns.",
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
      select: { id: true, serviceType: true, createdAt: true },
    }),
    prisma.quote.findMany({
      where: { businessId },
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
      select: { id: true, status: true, completedAt: true, createdAt: true },
    }),
    prisma.invoice.findMany({
      where: { businessId },
      orderBy: { createdAt: "desc" },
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
  const weekly = buildBusinessReport({
    period: "weekly",
    targetCurrency,
    now,
    leads,
    quotes,
    jobs,
    invoices,
  });
  const monthly = buildBusinessReport({
    period: "monthly",
    targetCurrency,
    now,
    leads,
    quotes,
    jobs,
    invoices,
  });

  return (
    <ReportsClient
      weekly={weekly}
      monthly={monthly}
      businessName={businessName}
      workLabel={workLabel}
    />
  );
}
