"use client";

import { useCallback, useEffect, useState } from "react";
import { SettlevoLogo } from "@/components/brand/SettlevoLogo";

const SPLASH_SESSION_KEY = "settlevo-splash-shown";

/**
 * Branded standalone PWA launch splash overlay.
 * Activated before React hydration via `html[data-pwa-splash="1"]` in RootLayout so
 * installed mobile launches transition seamlessly from the OS splash to Settlevo's
 * Breakout Seal mark, official tagline, and product caption without a flash of UI.
 */
export function LaunchSplash() {
  const [hidden, setHidden] = useState(false);

  const dismissSplash = useCallback(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    if (!root.hasAttribute("data-pwa-splash")) {
      setHidden(true);
      return;
    }

    root.setAttribute("data-pwa-splash", "fading");
    window.setTimeout(() => {
      root.removeAttribute("data-pwa-splash");
      setHidden(true);
    }, 300);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const root = document.documentElement;
    if (root.getAttribute("data-pwa-splash") !== "1") {
      return;
    }

    try {
      window.sessionStorage?.setItem(SPLASH_SESSION_KEY, "1");
    } catch {}

    const prefersReducedMotion = Boolean(
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    );
    const holdMs = prefersReducedMotion ? 350 : 950;
    const timer = window.setTimeout(dismissSplash, holdMs);

    return () => window.clearTimeout(timer);
  }, [dismissSplash]);

  if (hidden) return null;

  return (
    <div
      role="status"
      aria-label="Loading Settlevo — Keep Every Job and Payment on Track"
      onClick={dismissSplash}
      className="settlevo-launch-splash fixed inset-0 z-[100] flex-col items-center justify-between px-6 pt-[max(3rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] text-white select-none cursor-pointer"
      style={{
        background:
          "radial-gradient(circle at 50% 38%, rgba(52, 211, 153, 0.16), transparent 52%), linear-gradient(180deg, #0D5C4E 0%, #09453A 100%)",
      }}
    >
      <div className="h-6" aria-hidden="true" />

      <div className="flex flex-col items-center text-center max-w-xs">
        <div className="p-2 rounded-[26px] bg-white/[0.06] ring-1 ring-[#34D399]/25 shadow-2xl mb-5">
          <SettlevoLogo variant="icon" size={76} finish="dark" />
        </div>
        <h1
          className="text-[32px] font-extrabold leading-none text-white"
          style={{ letterSpacing: "-0.035em" }}
        >
          Settlevo
        </h1>
        <p className="mt-2.5 text-[15px] font-medium leading-snug text-[#A7F3D0]">
          Keep Every Job and Payment on Track.
        </p>
      </div>

      <div className="flex flex-col items-center text-center gap-1.5">
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D1FAE5]/90">
          Order-to-Payment Operating System
        </span>
        <span className="text-[11px] font-medium text-white/65">
          Requests · Quotes · Jobs · Invoices · Payments
        </span>
      </div>
    </div>
  );
}
