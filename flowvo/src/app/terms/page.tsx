import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";
import { SettlevoLogo } from "@/components/brand/SettlevoLogo";

export const metadata: Metadata = {
  title: "Terms of Service — Settlevo",
  description: "Terms of use for Settlevo business workspaces and customer document portals.",
};

export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)] flex flex-col">
      <header className="border-b border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <SettlevoLogo variant="icon" size={28} />
            <span className="font-bold text-base tracking-tight">Settlevo</span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--color-primary-subtle)] text-[var(--color-primary)] text-xs font-semibold">
            <FileText className="w-3.5 h-3.5" />
            <span>Effective December 2026</span>
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Terms of Service</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Please read these terms carefully before creating a Settlevo workspace or sending quotes and invoices through the platform.
          </p>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-5 sm:p-7 space-y-5 text-xs sm:text-sm leading-relaxed text-[var(--color-text-secondary)]">
          <section className="space-y-1.5">
            <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">1. Service Scope</h2>
            <p>
              Settlevo provides order-to-payment software tools for managing customer requests, quotes, job tracking, digital invoices, and printable receipts. Each business using Settlevo is solely responsible for the accuracy of its pricing, taxes, bank details, and service delivery to its customers.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">2. Payments &amp; Settlement</h2>
            <p>
              Online checkouts and split bank settlements are facilitated by licensed payment processors (such as Paystack and Stripe) subject to their compliance and settlement timelines. Direct bank transfers made outside online checkout are verified and confirmed by the issuing business owner.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">3. Early Access Program</h2>
            <p>
              During early access, features may be improved continuously with zero-disturbance updates. We recommend exporting periodic CSV backups of critical business records from your workspace.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">4. Acceptable Use</h2>
            <p>
              You may not use Settlevo for fraudulent invoicing, phishing, illegal goods or services, or unauthorized access attempts. Accounts violating compliance or security rules may be suspended to protect customers and payment partners.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">5. Support</h2>
            <p>
              Reach our support team anytime at{" "}
              <a href="mailto:support@settlevo.app" className="text-[var(--color-primary)] font-semibold hover:underline">
                support@settlevo.app
              </a>
              .
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
