"use client";

import { useEffect, useRef } from "react";
import {
  checkNativeAppInstalled,
  clearPwaInstalledMark,
  markPwaInstalled,
  type BeforeInstallPromptEvent,
} from "@/lib/pwa";

export function PWARegister() {
  const lastUpdateCheckRef = useRef(0);

  useEffect(() => {
    if (typeof window === "undefined") return;

    void checkNativeAppInstalled();

    let activeRegistration: ServiceWorkerRegistration | undefined;
    const triggerSafeUpdateCheck = () => {
      if (!activeRegistration) return;
      const now = Date.now();
      if (now - lastUpdateCheckRef.current < 60_000) return;
      lastUpdateCheckRef.current = now;
      void activeRegistration.update().catch(() => {});
    };

    if ("serviceWorker" in navigator) {
      const registerSW = () => {
        navigator.serviceWorker
          .register("/sw.js", { updateViaCache: "none" })
          .then((registration) => {
            activeRegistration = registration;
            lastUpdateCheckRef.current = Date.now();
            void registration.update().catch(() => {});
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
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        triggerSafeUpdateCheck();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", triggerSafeUpdateCheck);

    // Ensure listeners stay bound even if inline bootstrapper ran late
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      window.__settlevoDeferredInstallPrompt = e as BeforeInstallPromptEvent;
      clearPwaInstalledMark();
      window.dispatchEvent(new CustomEvent("settlevo:pwa-installable"));
    };
    const handleAppInstalled = () => {
      window.__settlevoDeferredInstallPrompt = null;
      markPwaInstalled();
      window.dispatchEvent(new CustomEvent("settlevo:pwa-installed"));
    };

    if (!window.__settlevoInstallListenersBound) {
      window.__settlevoInstallListenersBound = true;
      window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.addEventListener("appinstalled", handleAppInstalled);
    }

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", triggerSafeUpdateCheck);
    };
  }, []);

  // Service worker updates happen silently via skipWaiting() + clients.claim() + network-first fetches.
  return null;
}
