"use client";

import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  FileText,
  Briefcase,
  Receipt,
  BarChart3,
  Settings,
  ShieldCheck,
  HelpCircle,
  LogOut,
  Smartphone,
} from "lucide-react";
import { LiveSyncProvider } from "@/components/live/LiveSyncProvider";
import { LiveStatusBadge } from "@/components/live/LiveStatusBadge";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { SettlevoLogo } from "@/components/brand/SettlevoLogo";
import { MobileInstallPrompt } from "@/components/pwa/MobileInstallPrompt";
import { FirstTimeTutorialModal } from "@/components/onboarding/FirstTimeTutorialModal";
import { isPwaInstalled, triggerNativeInstall } from "@/lib/pwa";

interface AppShellProps {
  children: React.ReactNode;
  isPlatformAdmin?: boolean;
  user?: {
    email: string;
    name?: string | null;
    business?: {
      name: string;
      slug: string;
      logoUrl?: string | null;
      workLabel?: string | null;
    } | null;
  } | null;
}

function subscribeInstallEvent(callback: () => void) {
  window.addEventListener("settlevo:pwa-installed", callback);
  return () => window.removeEventListener("settlevo:pwa-installed", callback);
}

export function AppShell({ children, user, isPlatformAdmin = false }: AppShellProps) {
  const pathname = usePathname();
  const installed = useSyncExternalStore(
    subscribeInstallEvent,
    isPwaInstalled,
    () => false
  );

  const workLabel = user?.business?.workLabel || "Orders & Jobs";
  const workShortLabel =
    workLabel.toLowerCase() === "orders & jobs"
      ? "Work"
      : workLabel.split(" ")[0].slice(0, 10);

  const navItems = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/leads", label: "Requests", icon: Users },
    { href: "/quotes", label: "Quotes", icon: FileText },
    { href: "/jobs", label: workLabel, icon: Briefcase },
    { href: "/invoices", label: "Invoices", icon: Receipt },
    { href: "/reports", label: "Reports", icon: BarChart3 },
    { href: "/settings", label: "Settings", icon: Settings },
    ...(isPlatformAdmin ? [{ href: "/admin", label: "Platform Admin", icon: ShieldCheck }] : []),
  ];

  const handleInstallClick = async () => {
    const result = await triggerNativeInstall();
    if (result === "unavailable") {
      window.dispatchEvent(new CustomEvent("settlevo:trigger-mobile-install"));
    }
  };

  return (
    <LiveSyncProvider>
      <div className="min-h-screen bg-[var(--color-bg)] flex flex-col md:flex-row text-[var(--color-text)]">
        {/* Desktop Sidebar (240px wide) */}
        <aside className="hidden md:flex flex-col w-[240px] shrink-0 border-r border-[var(--color-border)] bg-[var(--color-surface)] min-h-screen sticky top-0 h-screen justify-between p-4">
          <div className="flex flex-col gap-6">
            {/* Brand header */}
            <div className="flex items-center gap-2.5 px-2 py-1">
              {user?.business?.logoUrl ? (
                <div className="w-8 h-8 rounded-lg border border-[var(--color-border)] bg-white flex items-center justify-center overflow-hidden shrink-0 p-0.5 shadow-2xs">
                  <img
                    src={user.business.logoUrl}
                    alt={user.business.name}
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <SettlevoLogo variant="icon" size={32} />
              )}
              <div className="flex flex-col min-w-0">
                <span className="font-bold text-lg leading-tight tracking-tight text-[var(--color-text)]">
                  Settlevo
                </span>
                <span className="text-[11px] text-[var(--color-text-muted)] truncate max-w-[150px]">
                  {user?.business?.name || "Business"}
                </span>
              </div>
            </div>

            {/* Navigation Links */}
            <nav className="flex flex-col gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href || pathname?.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-md)] text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-[var(--color-primary-subtle)] text-[var(--color-primary)] font-semibold"
                        : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text)]"
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-[var(--color-primary)]" : "text-[var(--color-text-muted)]"}`} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Bottom Sidebar: Native App Install Action & User profile */}
          <div className="flex flex-col gap-3">
            {!installed && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold bg-[var(--color-primary-subtle)] text-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-white transition-all cursor-pointer shadow-2xs group"
                title="Install Settlevo App"
              >
                <div className="flex items-center gap-2">
                  <Smartphone className="w-4 h-4 shrink-0 text-[var(--color-primary)] group-hover:text-white transition-colors" />
                  <span>Install App</span>
                </div>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-white dark:bg-neutral-800 text-[var(--color-primary)] group-hover:bg-white/20 group-hover:text-white">
                  App
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent("settlevo:open-tutorial"))}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[var(--radius-md)] text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text)] transition-colors cursor-pointer"
            >
              <HelpCircle className="w-4 h-4 shrink-0 text-[var(--color-text-muted)]" />
              <span>Quick App Guide</span>
            </button>

            {/* User profile & logout */}
            <div className="border-t border-[var(--color-border)] pt-3 flex flex-col gap-2">
              <div className="px-2 py-1">
                <p className="text-xs font-semibold text-[var(--color-text)] truncate">
                  {user?.email || "Owner"}
                </p>
                <p className="text-[11px] text-[var(--color-text-muted)] truncate">
                  {user?.business?.name || "Solo Operator"}
                </p>
              </div>
              <form action="/api/auth/logout" method="POST">
                <button
                  type="submit"
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-[var(--radius-md)] text-sm font-medium text-[var(--color-text-muted)] hover:text-[var(--color-error)] hover:bg-red-50 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Log out</span>
                </button>
              </form>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-8">
          {/* Mobile Header */}
          <header className="md:hidden flex items-center justify-between px-3 py-2.5 bg-[var(--color-surface)] border-b border-[var(--color-border)] sticky top-0 z-20 shadow-sm">
            <Link href="/dashboard" className="flex items-center gap-2 min-w-0 pr-2">
              {user?.business?.logoUrl ? (
                <div className="w-7 h-7 rounded-md border border-[var(--color-border)] bg-white flex items-center justify-center overflow-hidden shrink-0 p-0.5 shadow-2xs">
                  <img
                    src={user.business.logoUrl}
                    alt={user.business.name}
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <SettlevoLogo variant="icon" size={28} />
              )}
              <div className="flex flex-col min-w-0">
                <span className="font-bold text-sm text-[var(--color-text)] leading-tight">Settlevo</span>
                <span className="text-[10px] text-[var(--color-text-muted)] truncate max-w-[90px] xs:max-w-[120px]">
                  {user?.business?.name || "Business"}
                </span>
              </div>
            </Link>
            <div className="flex items-center gap-1 shrink-0">
              {!installed && (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="p-2 rounded-full text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] hover:bg-[var(--color-surface-muted)] transition-colors cursor-pointer"
                  title="Install App"
                  aria-label="Install App"
                >
                  <Smartphone className="w-4 h-4" />
                </button>
              )}
              <NotificationBell />
              <Link
                href="/reports"
                className={`p-2 rounded-full transition-colors cursor-pointer ${
                  pathname?.startsWith("/reports")
                    ? "bg-[var(--color-primary-subtle)] text-[var(--color-primary)]"
                    : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                }`}
                title="Reports"
                aria-label="Reports"
              >
                <BarChart3 className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("settlevo:open-tutorial"))}
                className="p-2 rounded-full text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] transition-colors cursor-pointer"
                title="Quick App Guide"
                aria-label="Quick App Guide"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
              <ThemeToggle />
              {isPlatformAdmin && (
                <Link
                  href="/admin"
                  className={`p-2 rounded-full transition-colors cursor-pointer ${
                    pathname === "/admin"
                      ? "bg-[var(--color-primary-subtle)] text-[var(--color-primary)]"
                      : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                  }`}
                  title="Platform Admin"
                  aria-label="Platform Admin"
                >
                  <ShieldCheck className="w-4 h-4" />
                </Link>
              )}
              <Link
                href="/settings"
                className={`p-2 rounded-full transition-colors cursor-pointer ${
                  pathname === "/settings"
                    ? "bg-[var(--color-primary-subtle)] text-[var(--color-primary)]"
                    : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                }`}
                title="Settings"
                aria-label="Settings"
              >
                <Settings className="w-4 h-4" />
              </Link>
            </div>
          </header>

          {/* Desktop Top Header Bar with Live Indicator & Notifications */}
          <header className="hidden md:flex items-center justify-between px-8 py-3 bg-[var(--color-surface)] border-b border-[var(--color-border)] sticky top-0 z-10 shadow-sm">
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Business
              </span>
              <span className="text-xs text-[var(--color-border-strong)]">/</span>
              <span className="text-xs font-semibold text-[var(--color-text)]">
                {user?.business?.name || "Settlevo Business"}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <NotificationBell />
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("settlevo:open-tutorial"))}
                className="p-2 rounded-full text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] transition-colors cursor-pointer"
                title="Quick App Guide"
                aria-label="Quick App Guide"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
              <ThemeToggle />
              <LiveStatusBadge />
            </div>
          </header>

          {/* Page Content Container */}
          <main className="flex-1 p-4 md:p-8 max-w-[var(--container-max)] w-full mx-auto">
            {children}
          </main>

          {/* Mobile Bottom Tab Bar - Direct 5-Stage Access with safe-area spacing */}
          <nav className="md:hidden fixed bottom-0 left-0 right-0 min-h-[60px] pb-[env(safe-area-inset-bottom,0px)] bg-[var(--color-surface)] border-t border-[var(--color-border)] flex items-center justify-around px-1 pt-1 z-30 shadow-lg">
            <Link
              href="/dashboard"
              className={`flex flex-col items-center justify-center flex-1 py-1.5 gap-1 transition-colors ${
                pathname === "/dashboard" ? "text-[var(--color-primary)] font-semibold" : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              <span className="text-[10px]">Home</span>
            </Link>
            <Link
              href="/leads"
              className={`flex flex-col items-center justify-center flex-1 py-1.5 gap-1 transition-colors ${
                pathname?.startsWith("/leads") ? "text-[var(--color-primary)] font-semibold" : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
              }`}
            >
              <Users className="w-4 h-4" />
              <span className="text-[10px]">Requests</span>
            </Link>
            <Link
              href="/quotes"
              className={`flex flex-col items-center justify-center flex-1 py-1.5 gap-1 transition-colors ${
                pathname?.startsWith("/quotes") ? "text-[var(--color-primary)] font-semibold" : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
              }`}
            >
              <FileText className="w-4 h-4" />
              <span className="text-[10px]">Quotes</span>
            </Link>
            <Link
              href="/jobs"
              className={`flex flex-col items-center justify-center flex-1 py-1.5 gap-1 transition-colors ${
                pathname?.startsWith("/jobs") ? "text-[var(--color-primary)] font-semibold" : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
              }`}
            >
              <Briefcase className="w-4 h-4" />
              <span className="text-[10px] truncate max-w-[64px]">{workShortLabel}</span>
            </Link>
            <Link
              href="/invoices"
              className={`flex flex-col items-center justify-center flex-1 py-1.5 gap-1 transition-colors ${
                pathname?.startsWith("/invoices") ? "text-[var(--color-primary)] font-semibold" : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
              }`}
            >
              <Receipt className="w-4 h-4" />
              <span className="text-[10px]">Invoices</span>
            </Link>
          </nav>
        </div>

        {/* Mobile App Install Prompt & First-Time Guided Tour */}
        <MobileInstallPrompt />
        <FirstTimeTutorialModal />
      </div>
    </LiveSyncProvider>
  );
}
