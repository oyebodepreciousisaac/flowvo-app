"use client";

import React, { useState, useEffect, useCallback, useSyncExternalStore } from "react";
import { Download, X, Share2, Smartphone } from "lucide-react";
import {
  PWA_DISMISSED_STORAGE_KEY,
  checkNativeAppInstalled,
  hasNativeInstallPrompt,
  isIosSafariDevice,
  isPwaInstalled,
  triggerNativeInstall,
} from "@/lib/pwa";

const DISMISS_DURATION_DAYS = 30;

function subscribeInstallState(cb: () => void) {
  window.addEventListener("settlevo:pwa-installed", cb);
  window.addEventListener("settlevo:pwa-installable", cb);
  return () => {
    window.removeEventListener("settlevo:pwa-installed", cb);
    window.removeEventListener("settlevo:pwa-installable", cb);
  };
}

function isBannerDismissedRecently(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const dismissedAt = window.localStorage.getItem(PWA_DISMISSED_STORAGE_KEY);
    if (!dismissedAt) return false;
    const daysSince = (Date.now() - parseInt(dismissedAt, 10)) / (1000 * 60 * 60 * 24);
    return Number.isFinite(daysSince) && daysSince < DISMISS_DURATION_DAYS;
  } catch {
    return false;
  }
}

export function MobileInstallPrompt() {
  const [showBanner, setShowBanner] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);

  const alreadyInstalled = useSyncExternalStore(
    subscribeInstallState,
    isPwaInstalled,
    () => false
  );
  const nativePromptReady = useSyncExternalStore(
    subscribeInstallState,
    hasNativeInstallPrompt,
    () => false
  );

  const triggerInstallFlow = useCallback(async () => {
    if (isPwaInstalled()) {
      setShowBanner(false);
      setShowIosGuide(false);
      return;
    }

    if (hasNativeInstallPrompt()) {
      const outcome = await triggerNativeInstall();
      setShowBanner(false);
      if (outcome === "dismissed") {
        try {
          window.localStorage.setItem(PWA_DISMISSED_STORAGE_KEY, Date.now().toString());
        } catch {}
      }
      return;
    }

    // Apple iOS Safari forbids JS 1-tap prompts — show concise iOS sheet only when explicitly tapped
    if (isIosSafariDevice()) {
      setShowIosGuide(true);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    void checkNativeAppInstalled();

    const handleTriggerInstall = () => {
      void triggerInstallFlow();
    };
    window.addEventListener("settlevo:trigger-mobile-install", handleTriggerInstall);

    return () => {
      window.removeEventListener("settlevo:trigger-mobile-install", handleTriggerInstall);
    };
  }, [triggerInstallFlow]);

  // Only show the automatic floating mobile banner when the browser actually gave us
  // a real 1-tap native install prompt AND the app is not installed or recently dismissed.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (alreadyInstalled || !nativePromptReady || isBannerDismissedRecently()) {
      const hideTimer = window.setTimeout(() => setShowBanner(false), 0);
      return () => window.clearTimeout(hideTimer);
    }

    const bannerTimer = window.setTimeout(() => {
      if (!isPwaInstalled() && hasNativeInstallPrompt() && !isBannerDismissedRecently()) {
        setShowBanner(true);
      }
    }, 2000);

    return () => window.clearTimeout(bannerTimer);
  }, [alreadyInstalled, nativePromptReady]);

  const handleDismissBanner = () => {
    setShowBanner(false);
    try {
      window.localStorage.setItem(PWA_DISMISSED_STORAGE_KEY, Date.now().toString());
    } catch {}
  };

  return (
    <>
      {showBanner && !alreadyInstalled && nativePromptReady && (
        <div className="md:hidden fixed bottom-[68px] left-3 right-3 z-40 animate-in slide-in-from-bottom-5 duration-300">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl p-3 shadow-xl flex items-center justify-between gap-3 text-[var(--color-text)]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[#0D5C4E] flex items-center justify-center shrink-0 shadow-2xs">
                <img src="/settlevo-icon.svg?v=8" alt="Settlevo Icon" className="w-6 h-6 object-contain" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-bold text-xs leading-tight truncate">Install Settlevo App</span>
                <span className="text-[11px] text-[var(--color-text-muted)] truncate">
                  1-tap install on your phone
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void triggerInstallFlow()}
                className="px-3 py-1.5 bg-[var(--color-primary)] text-white text-xs font-semibold rounded-lg hover:bg-[var(--color-primary-hover)] transition-colors flex items-center gap-1 shadow-2xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Install</span>
              </button>
              <button
                type="button"
                onClick={handleDismissBanner}
                className="p-1.5 text-[var(--color-text-muted)] hover:text-[var(--color-text)] rounded-lg transition-colors cursor-pointer"
                aria-label="Dismiss banner"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Concise iOS Safari guide — shown ONLY when an iPhone/iPad user manually taps Install App */}
      {showIosGuide && !alreadyInstalled && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-xs animate-in fade-in duration-200 p-0 md:p-4">
          <div className="bg-[var(--color-surface)] border-t md:border border-[var(--color-border)] rounded-t-2xl md:rounded-2xl p-5 shadow-2xl flex flex-col gap-4 w-full max-w-md text-[var(--color-text)]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[var(--color-primary)]" />
                <h3 className="font-bold text-sm text-[var(--color-text)]">
                  Add Settlevo to Home Screen
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="p-1 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-[var(--color-text)]">
              <div className="flex items-start gap-3 p-3 rounded-xl bg-[var(--color-surface-muted)] border border-[var(--color-border)]">
                <span className="w-5 h-5 rounded-full bg-[var(--color-primary)] text-white font-bold flex items-center justify-center text-[10px] shrink-0 mt-0.5">
                  1
                </span>
                <p className="text-[var(--color-text-muted)]">
                  Tap <Share2 className="w-3.5 h-3.5 inline mx-0.5 text-[var(--color-primary)]" /> <strong>Share</strong> in Safari, then choose <strong>Add to Home Screen</strong> and tap <strong>Add</strong>.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="w-full py-2.5 bg-[var(--color-primary)] text-white font-semibold text-xs rounded-xl cursor-pointer hover:bg-[var(--color-primary-hover)] transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
}
