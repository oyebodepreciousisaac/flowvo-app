import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { SettlevoLogo } from "@/components/brand/SettlevoLogo";

export const metadata: Metadata = {
  title: "Privacy Policy — Settlevo",
  description: "How Settlevo handles business account, customer, and payment information.",
};

export default function PrivacyPolicyPage() {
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
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Effective December 2026</span>
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Privacy Policy</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Settlevo helps service professionals and custom-order businesses manage requests, quotes, jobs, invoices, and payments cleanly.
          </p>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-5 sm:p-7 space-y-5 text-xs sm:text-sm leading-relaxed text-[var(--color-text-secondary)]">
          <section className="space-y-1.5">
            <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">1. Information We Collect</h2>
            <p>
              We store the information you provide to operate your workspace: your business name, email address, phone/WhatsApp number, logo, bank settlement details, optional payment keys, and the customer requests, quotes, jobs, and invoices you create.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">2. Security &amp; Encryption</h2>
            <p>
              Account passwords are hashed using bcrypt. Sensitive payment credentials and stored bank settlement details are encrypted at rest using AES-256-GCM. Each workspace is strictly isolated server-side by business ID.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">3. Payments &amp; Third-Party Processors</h2>
            <p>
              When online card, transfer, or USSD payments are enabled, transactions are processed directly through verified payment partners (such as Paystack or Stripe). Settlevo does not store raw customer card numbers.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">4. Your Data Ownership &amp; Exports</h2>
            <p>
              You own your business and customer records. You can export your Requests, Quotes, Orders &amp; Jobs, Invoices, and Reports to CSV or print/save PDF copies at any time.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">5. Contact</h2>
            <p>
              Questions, data deletion requests, or feedback can be submitted inside your workspace via the Help &amp; Feedback button or emailed to{" "}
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
