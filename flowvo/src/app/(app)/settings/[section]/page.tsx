import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  Building2,
  CreditCard,
  Globe2,
  Lock,
  Tags,
} from "lucide-react";
import {
  getSettingsContext,
  SETTINGS_SECTIONS,
  type SettingsSectionSlug,
} from "../settings-data";
import { BusinessProfileForm, type SectionKey } from "../BusinessProfileForm";
import { ChangePasswordForm } from "../ChangePasswordForm";
import { ReplayTutorialCard } from "../ReplayTutorialCard";

const SLUG_TO_FORM_SECTION: Partial<Record<SettingsSectionSlug, SectionKey>> = {
  profile: "identity",
  catalog: "catalog",
  payments: "payments",
  booking: "booking",
  automation: "automation",
};

const SLUG_ICONS: Record<SettingsSectionSlug, React.ComponentType<{ className?: string }>> = {
  profile: Building2,
  catalog: Tags,
  payments: CreditCard,
  booking: Globe2,
  automation: Bell,
  security: Lock,
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ section: string }>;
}): Promise<Metadata> {
  const { section } = await params;
  const meta = SETTINGS_SECTIONS.find((s) => s.slug === section);
  if (!meta) return { title: "Settings — Settlevo" };
  return { title: `${meta.shortTitle} — Settings — Settlevo` };
}

export default async function SettingsSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const currentMeta = SETTINGS_SECTIONS.find((s) => s.slug === section);
  if (!currentMeta) {
    notFound();
  }

  const { appOrigin, initialBusiness } = await getSettingsContext();
  const formSection = SLUG_TO_FORM_SECTION[currentMeta.slug];

  return (
    <div className="space-y-5">
      {/* Top Back Navigation (Mobile + Clean Breadcrumb) */}
      <div className="flex flex-col gap-2">
        <Link
          href="/settings"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-primary)] hover:underline w-fit py-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>All Settings</span>
        </Link>

        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-text)]">
            {currentMeta.title}
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-[var(--color-text-secondary)]">
            {currentMeta.description}
          </p>
        </div>
      </div>

      {/* Responsive Desktop Side-Nav + Focused Panel */}
      <div className="flex flex-col md:flex-row gap-6 items-start">
        <nav
          aria-label="Settings sections"
          className="hidden md:flex flex-col w-60 shrink-0 gap-1 bg-[var(--color-surface)] p-2 rounded-[var(--radius-lg)] border border-[var(--color-border)] shadow-[var(--shadow-card)]"
        >
          {SETTINGS_SECTIONS.map((item) => {
            const Icon = SLUG_ICONS[item.slug];
            const isActive = item.slug === currentMeta.slug;
            return (
              <Link
                key={item.slug}
                href={`/settings/${item.slug}`}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-[var(--radius-md)] text-xs font-semibold transition-colors ${
                  isActive
                    ? "bg-[var(--color-primary-subtle)] text-[var(--color-primary)]"
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text)]"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? "text-[var(--color-primary)]" : "text-[var(--color-text-muted)]"
                  }`}
                />
                <span className="truncate">{item.shortTitle}</span>
              </Link>
            );
          })}
        </nav>

        <div className="w-full max-w-[var(--container-narrow)] min-w-0 flex-1 space-y-4">
          {currentMeta.slug === "security" ? (
            <>
              <div className="bg-[var(--color-surface)] rounded-[var(--radius-lg)] border border-[var(--color-border)] shadow-[var(--shadow-card)] p-4 sm:p-6">
                <h2 className="text-sm font-bold text-[var(--color-text)] mb-1">
                  Change Login Password
                </h2>
                <p className="text-xs text-[var(--color-text-muted)] mb-3">
                  Changing your password automatically signs out all other active devices.
                </p>
                <ChangePasswordForm />
              </div>

              <ReplayTutorialCard />
            </>
          ) : (
            <BusinessProfileForm
              appOrigin={appOrigin}
              initialBusiness={initialBusiness}
              activeSection={formSection}
            />
          )}
        </div>
      </div>
    </div>
  );
}
