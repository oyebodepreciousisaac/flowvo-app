"use client";

import { useEffect, useRef, useState } from "react";
import { RefreshCw, X } from "lucide-react";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform?: string }>;
}

declare global {
  interface Window {
    __settlevoDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

export function PWARegister() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const hadControllerRef = useRef(false);
  const lastUpdateCheckRef = useRef(0);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    hadControllerRef.current = Boolean(navigator.serviceWorker.controller);
    let activeRegistration: ServiceWorkerRegistration | undefined;

    const triggerSafeUpdateCheck = () => {
      if (!activeRegistration) return;
      const now = Date.now();
      if (now - lastUpdateCheckRef.current < 60_000) return;
      lastUpdateCheckRef.current = now;
      void activeRegistration.update().catch(() => {});
    };

    const registerSW = () => {
      navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then((registration) => {
          activeRegistration = registration;

          // Prompt an immediate background update check once registered
          lastUpdateCheckRef.current = Date.now();
          void registration.update().catch(() => {});

          registration.addEventListener("updatefound", () => {
            const newWorker = registration.installing;
            if (!newWorker) return;
            newWorker.addEventListener("statechange", () => {
              if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
                setUpdateAvailable(true);
              }
            });
          });
        })
        .catch((err) => {
          console.warn("[Settlevo PWA] ServiceWorker registration failed: ", err);
        });
    };

    if (document.readyState === "complete" || document.readyState === "interactive") {
      registerSW();
    } else {
      window.addEventListener("load", registerSW, { once: true });
    }

    const handleControllerChange = () => {
      if (hadControllerRef.current) {
        setUpdateAvailable(true);
      } else {
        hadControllerRef.current = true;
      }
    };
    navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        triggerSafeUpdateCheck();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", triggerSafeUpdateCheck);

    // Capture beforeinstallprompt event whenever it arrives
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      window.__settlevoDeferredInstallPrompt = e as BeforeInstallPromptEvent;
      window.dispatchEvent(new CustomEvent("settlevo:pwa-installable"));
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    const handleAppInstalled = () => {
      window.__settlevoDeferredInstallPrompt = null;
      window.dispatchEvent(new CustomEvent("settlevo:pwa-installed"));
    };
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", triggerSafeUpdateCheck);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (!updateAvailable) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[76px] md:bottom-5 right-3 left-3 md:left-auto md:w-96 z-50 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl p-3.5 shadow-xl flex items-center justify-between gap-3 text-[var(--color-text)]"
    >
      <div className="min-w-0">
        <p className="text-xs font-bold text-[var(--color-text)]">Update Ready</p>
        <p className="text-[11px] text-[var(--color-text-muted)]">
          Tap refresh to load the latest version of Settlevo.
        </p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
        <button
          type="button"
          onClick={() => setUpdateAvailable(false)}
          aria-label="Dismiss update notification"
          className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
