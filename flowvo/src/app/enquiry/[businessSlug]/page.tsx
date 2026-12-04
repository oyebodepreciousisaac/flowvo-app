import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getCategoryConfig } from "@/lib/business-presets";
import EnquiryForm from "./EnquiryForm";

interface PageProps {
  params: Promise<{ businessSlug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { businessSlug } = await params;
  const business = await prisma.business.findUnique({
    where: { slug: businessSlug },
    select: { name: true },
  });

  if (!business) {
    return { title: "Enquiry — Settlevo" };
  }

  return {
    title: `Enquire with ${business.name}`,
    description: `Submit a request or custom order enquiry directly to ${business.name}.`,
  };
}

export default async function EnquiryPage({ params }: PageProps) {
  const { businessSlug } = await params;

  const business = await prisma.business.findUnique({
    where: { slug: businessSlug },
    select: {
      id: true,
      name: true,
      slug: true,
      logoUrl: true,
      businessCategory: true,
    },
  });

  if (!business) {
    notFound();
  }

  const categoryConfig = getCategoryConfig(business.businessCategory);

  return (
    <div className="min-h-screen bg-[var(--color-bg)] flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-[560px] w-full mx-auto">
        {/* Business Branding Header */}
        <div className="text-center mb-8">
          {business.logoUrl ? (
            <div className="flex justify-center mb-3">
              <img
                src={business.logoUrl}
                alt={business.name}
                className="h-12 w-auto max-w-[180px] object-contain"
              />
            </div>
          ) : (
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[var(--color-primary-subtle)] text-[var(--color-primary)] font-bold text-lg mb-3">
              {business.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text)] sm:text-3xl">
            {business.name}
          </h1>
          <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
            Tell us what you need, and we&apos;ll respond with pricing and next steps.
          </p>
        </div>

        {/* Form Card */}
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] shadow-[var(--shadow-card)] rounded-[var(--radius-lg)] p-5 sm:p-8">
          <EnquiryForm
            businessSlug={business.slug}
            businessName={business.name}
            serviceFieldLabel={categoryConfig.serviceFieldLabel}
            servicePlaceholder={categoryConfig.servicePlaceholder}
            detailsPlaceholder={categoryConfig.detailsPlaceholder}
            sourceOptions={categoryConfig.sourceOptions}
          />
        </div>

        {/* Footer Note */}
        <p className="mt-6 text-center text-xs text-[var(--color-text-muted)]">
          Powered by Settlevo. Your information is sent directly to {business.name}.
        </p>
      </div>
    </div>
  );
}
