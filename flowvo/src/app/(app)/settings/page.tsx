import type { Metadata } from "next";
import Link from "next/link";
import {
  Bell,
  Building2,
  ChevronRight,
  CreditCard,
  Globe2,
  Lock,
  LogOut,
  Tags,
} from "lucide-react";
import { getSettingsContext } from "./settings-data";
import { SettingsHashRedirector } from "./SettingsHashRedirector";

export const metadata: Metadata = { title: "Settings — Settlevo" };

export default async function SettingsHubPage() {
  const { initialBusiness, summaries } = await getSettingsContext();

  const groups = [
    {
      label: "Business & Storefront",
      items: [
        {
          href: "/settings/profile",
          title: "Business Logo, Identity & Type",
          summary: summaries.profile,
          icon: Building2,
          showLogo: Boolean(initialBusiness.logoUrl),
        },
        {
          href: "/settings/catalog",
          title: "Saved Price List & Catalog",
          summary: summaries.catalog,
          icon: Tags,
          showLogo: false,
        },
        {
          href: "/settings/booking",
          title: "Public Request Link & URL",
          summary: summaries.booking,
          icon: Globe2,
          showLogo: false,
          monoSummary: true,
        },
      ],
    },
    {
      label: "Money & Automation",
      items: [
        {
          href: "/settings/payments",
          title: "Bank Account & Payments",
          summary: summaries.payments,
          icon: CreditCard,
          showLogo: false,
        },
        {
          href: "/settings/automation",
          title: "Follow-Ups & Google Reviews",
          summary: summaries.automation,
          icon: Bell,
          showLogo: false,
        },
      ],
    },
    {
      label: "Account & Preferences",
      items: [
        {
          href: "/settings/security",
          title: "Password, Security & Guide",
          summary: summaries.security,
          icon: Lock,
          showLogo: false,
        },
      ],
    },
  ];

  return (
    <div className="space-y-6">
      <SettingsHashRedirector />

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text)]">Settings</h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Choose a section to update your business profile, catalog, payments, or account.
        </p>
      </div>

      <div className="max-w-[var(--container-narrow)] space-y-6">
        {groups.map((group) => (
          <section key={group.label} className="space-y-2">
            <h2 className="px-1 text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
              {group.label}
            </h2>
            <div className="bg-[var(--color-surface)] rounded-[var(--radius-lg)] border border-[var(--color-border)] shadow-[var(--shadow-card)] divide-y divide-[var(--color-border)] overflow-hidden">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex items-center justify-between gap-3 px-4 sm:px-5 py-4 hover:bg-[var(--color-surface-muted)]/60 active:bg-[var(--color-surface-muted)] transition-colors group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      {item.showLogo && initialBusiness.logoUrl ? (
                        <img
                          src={initialBusiness.logoUrl}
                          alt={initialBusiness.name}
                          className="w-10 h-10 rounded-xl object-contain border border-[var(--color-border)] bg-white p-0.5 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-xl bg-[var(--color-primary-subtle)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
                          <Icon className="w-4.5 h-4.5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition-colors">
                          {item.title}
                        </p>
                        <p
                          className={`text-xs text-[var(--color-text-muted)] truncate ${
                            item.monoSummary ? "font-mono" : ""
                          }`}
                        >
                          {item.summary}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[var(--color-text-muted)] group-hover:text-[var(--color-primary)] shrink-0 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                );
              })}
            </div>
          </section>
        ))}

        {/* Quick Mobile Log Out Access */}
        <div className="pt-2 md:hidden">
          <form action="/api/auth/logout" method="POST">
            <button
              type="submit"
              className="w-full flex items-center justify-center gap-2 h-11 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] text-sm font-semibold text-[var(--color-error)] hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors cursor-pointer shadow-2xs"
            >
              <LogOut className="w-4 h-4" />
              <span>Log out</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
