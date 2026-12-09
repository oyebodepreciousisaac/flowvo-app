import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { SettlevoLogo } from "@/components/brand/SettlevoLogo";
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  CreditCard,
  Scissors,
  Laptop,
  Wrench,
  Sparkles,
  Smartphone,
} from "lucide-react";

export default async function HomePage() {
  const session = await getCurrentSession();

  if (session) {
    redirect("/dashboard");
  }

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)] flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-[var(--color-border)] bg-[var(--color-surface)]/80 backdrop-blur-sm sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <SettlevoLogo variant="icon" size={30} />
            <span className="font-bold text-lg tracking-tight text-[var(--color-text)]">
              Settlevo
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/login"
              className="px-3.5 py-2 text-xs sm:text-sm font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition-colors"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-md)] bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white shadow-xs transition-colors"
            >
              <span>Get started</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1">
        <section className="max-w-5xl mx-auto px-4 sm:px-6 pt-12 pb-14 sm:pt-20 sm:pb-20">
          <div className="max-w-2xl space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--color-primary-subtle)] text-[var(--color-primary)] text-xs font-semibold">
              <Smartphone className="w-3.5 h-3.5" />
              <span>Early Access · Founding Service Businesses</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[var(--color-text)] leading-[1.12]">
              From customer request to paid receipt — without WhatsApp chaos.
            </h1>

            <p className="text-base sm:text-lg text-[var(--color-text-secondary)] leading-relaxed">
              Built for solar installers, electricians, AC &amp; plumbing technicians, freelancers, and
              custom-order pros. Send clear itemized quotes, track jobs, and collect verified bank or card payments on mobile.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              <Link
                href="/register"
                className="inline-flex items-center justify-center gap-2 px-6 h-12 rounded-[var(--radius-md)] bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white font-semibold text-sm shadow-sm transition-colors"
              >
                <span>Create free business account</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center justify-center px-6 h-12 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)] text-[var(--color-text)] font-semibold text-sm transition-colors"
              >
                Sign in to your account
              </Link>
            </div>
          </div>

          {/* Workflow Strip */}
          <div className="mt-12 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-5 rounded-[var(--radius-lg)] bg-[var(--color-surface)] border border-[var(--color-border)] shadow-[var(--shadow-card)] space-y-2">
              <div className="w-9 h-9 rounded-lg bg-[var(--color-primary-subtle)] text-[var(--color-primary)] flex items-center justify-center">
                <FileText className="w-4.5 h-4.5" />
              </div>
              <h2 className="text-sm font-bold text-[var(--color-text)]">1. Capture &amp; Quote</h2>
              <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                Share your public enquiry link or log WhatsApp/walk-in requests fast, then send an itemized quote using your saved catalog presets.
              </p>
            </div>

            <div className="p-5 rounded-[var(--radius-lg)] bg-[var(--color-surface)] border border-[var(--color-border)] shadow-[var(--shadow-card)] space-y-2">
              <div className="w-9 h-9 rounded-lg bg-[var(--color-primary-subtle)] text-[var(--color-primary)] flex items-center justify-center">
                <CheckCircle2 className="w-4.5 h-4.5" />
              </div>
              <h2 className="text-sm font-bold text-[var(--color-text)]">2. Fulfil Your Way</h2>
              <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                Bill right when a customer accepts custom orders, or invoice after completion for services and projects.
              </p>
            </div>

            <div className="p-5 rounded-[var(--radius-lg)] bg-[var(--color-surface)] border border-[var(--color-border)] shadow-[var(--shadow-card)] space-y-2">
              <div className="w-9 h-9 rounded-lg bg-[var(--color-primary-subtle)] text-[var(--color-primary)] flex items-center justify-center">
                <CreditCard className="w-4.5 h-4.5" />
              </div>
              <h2 className="text-sm font-bold text-[var(--color-text)]">3. Get Paid &amp; Track</h2>
              <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                Accept direct bank transfers with receipt proof, or online payments via Paystack &amp; Stripe, with clean printable PDF receipts.
              </p>
            </div>
          </div>
        </section>

        {/* Built for Custom & Service Businesses */}
        <section className="border-t border-[var(--color-border)] bg-[var(--color-surface)] py-12 sm:py-16">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-6">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-text)]">
                Adapts to how you work
              </h2>
              <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                Pick your business type on signup — terminology, presets, and billing defaults adjust automatically.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] space-y-2">
                <Scissors className="w-5 h-5 text-[var(--color-primary)]" />
                <h3 className="text-sm font-bold text-[var(--color-text)]">Handmade &amp; Custom Orders</h3>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Crocheters, fashion tailors, bakers, wig makers, and custom craft studios.
                </p>
              </div>

              <div className="p-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] space-y-2">
                <Laptop className="w-5 h-5 text-[var(--color-primary)]" />
                <h3 className="text-sm font-bold text-[var(--color-text)]">Freelancers &amp; Creatives</h3>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Designers, web developers, photographers, editors, and consultants.
                </p>
              </div>

              <div className="p-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] space-y-2">
                <Wrench className="w-5 h-5 text-[var(--color-primary)]" />
                <h3 className="text-sm font-bold text-[var(--color-text)]">Trades &amp; Field Services</h3>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Solar technicians, electricians, plumbers, AC engineers, and installers.
                </p>
              </div>

              <div className="p-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] space-y-2">
                <Sparkles className="w-5 h-5 text-[var(--color-primary)]" />
                <h3 className="text-sm font-bold text-[var(--color-text)]">General Services</h3>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Tutors, coaches, event vendors, and growing solo service brands.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--color-border)] py-6 px-4 text-xs text-[var(--color-text-muted)]">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>Settlevo — Order-to-Payment Operating System</span>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-[var(--color-text)] transition-colors">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-[var(--color-text)] transition-colors">
              Terms of Service
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
