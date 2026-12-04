import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { CheckCircle2, AlertCircle } from "lucide-react";

interface PageProps {
  params: Promise<{ unsubscribeToken: string }>;
  searchParams?: Promise<{ confirmed?: string }>;
}

export const metadata: Metadata = {
  title: "Unsubscribe from Review Requests — Settlevo",
};

export default async function UnsubscribePage({ params, searchParams }: PageProps) {
  const { unsubscribeToken } = await params;
  const search = searchParams ? await searchParams : {};

  const reviewRequest = await prisma.reviewRequest.findUnique({
    where: { unsubscribeToken },
    include: {
      business: { select: { name: true } },
    },
  });

  if (!reviewRequest) {
    return (
      <main className="min-h-screen flex items-center justify-center p-4 bg-[var(--color-background)]">
        <div className="w-full max-w-md bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-8 text-center shadow-[var(--shadow-card)] space-y-4">
          <div className="w-12 h-12 rounded-full bg-[var(--color-error-bg)] text-[var(--color-error)] flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-[var(--color-text)]">
            Invalid or expired link
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
            This unsubscribe link is not recognised or may have already expired.
          </p>
        </div>
      </main>
    );
  }

  async function confirmUnsubscribeAction() {
    "use server";
    const record = await prisma.reviewRequest.findUnique({
      where: { unsubscribeToken },
      include: { business: { select: { name: true } } },
    });
    if (!record) return;

    if (!record.unsubscribedAt) {
      const now = new Date();
      await prisma.reviewRequest.updateMany({
        where: {
          businessId: record.businessId,
          customerEmail: record.customerEmail,
          unsubscribedAt: null,
        },
        data: { unsubscribedAt: now },
      });

      await prisma.activityLog.create({
        data: {
          businessId: record.businessId,
          entityType: "review",
          entityId: record.id,
          eventType: "review.unsubscribed",
          status: "SUCCESS",
          detail: `Customer unsubscribed from review requests for ${record.business.name}`,
        },
      });
    }

    redirect(`/unsubscribe/${unsubscribeToken}?confirmed=1`);
  }

  const alreadyUnsubscribed = Boolean(reviewRequest.unsubscribedAt) || search.confirmed === "1";

  if (alreadyUnsubscribed) {
    return (
      <main className="min-h-screen flex items-center justify-center p-4 bg-[var(--color-background)]">
        <div className="w-full max-w-md bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-8 text-center shadow-[var(--shadow-card)] space-y-4">
          <div className="w-12 h-12 rounded-full bg-[var(--color-success-bg)] text-[var(--color-primary)] flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-[var(--color-text)]">
            You have been unsubscribed
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
            You will not receive any further review requests or feedback reminders from{" "}
            <strong className="text-[var(--color-text)]">{reviewRequest.business.name}</strong>.
          </p>
          <div className="pt-4 border-t border-[var(--color-border)]">
            <p className="text-xs text-[var(--color-text-muted)]">
              This preference has been recorded in compliance with privacy regulations. You can close this window.
            </p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-[var(--color-background)]">
      <div className="w-full max-w-md bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-8 text-center shadow-[var(--shadow-card)] space-y-5">
        <h1 className="text-xl font-bold text-[var(--color-text)]">
          Stop review reminders?
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
          Confirm below to stop receiving Google review requests from{" "}
          <strong className="text-[var(--color-text)]">{reviewRequest.business.name}</strong>.
        </p>
        <form action={confirmUnsubscribeAction}>
          <button
            type="submit"
            className="w-full h-11 rounded-[var(--radius-md)] bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Confirm Unsubscribe
          </button>
        </form>
      </div>
    </main>
  );
}
