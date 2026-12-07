"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { LiveContext } from "./LiveContext";
import { subscribeToLiveEvents } from "@/lib/live-channel";
import { Zap, X } from "lucide-react";

interface LiveSyncProviderProps {
  children: React.ReactNode;
  pollIntervalMs?: number;
}

export function LiveSyncProvider({
  children,
  pollIntervalMs = 45000,
}: LiveSyncProviderProps) {
  const router = useRouter();
  const [isLive, setIsLive] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);
  const [notification, setNotification] = useState<string | null>(null);

  const lastFingerprintRef = useRef<string | null>(null);
  const isPollingRef = useRef(false);
  const lastFetchAtRef = useRef(0);
  const backoffUntilRef = useRef(0);
  const dismissTimerRef = useRef<NodeJS.Timeout | null>(null);

  const showNotification = useCallback((message: string) => {
    setNotification(message);
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
    }
    dismissTimerRef.current = setTimeout(() => {
      setNotification(null);
    }, 4500);
  }, []);

  const clearNotification = useCallback(() => {
    setNotification(null);
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
    }
  }, []);

  const performSync = useCallback(
    async (reason?: string, force = false) => {
      if (isPollingRef.current) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      const now = Date.now();
      if (!force && (now - lastFetchAtRef.current < 8000 || now < backoffUntilRef.current)) {
        return;
      }

      isPollingRef.current = true;
      lastFetchAtRef.current = now;
      setIsSyncing(true);

      try {
        const res = await fetch("/api/live/status", { cache: "no-store" });
        if (res.status === 429 || res.status >= 500) {
          backoffUntilRef.current = Date.now() + 90_000;
          return;
        }
        if (res.ok) {
          backoffUntilRef.current = 0;
          const data = await res.json();
          setLastSyncTime(new Date());
          setIsLive(true);

          if (data.fingerprint) {
            if (
              lastFingerprintRef.current !== null &&
              lastFingerprintRef.current !== data.fingerprint
            ) {
              // Server state changed!
              router.refresh();

              // Formulate a friendly notification
              if (reason) {
                showNotification(reason);
              } else if (data.latestActivity?.eventType) {
                const eventType = data.latestActivity.eventType;
                if (eventType === "lead.created") {
                  showNotification("⚡ New customer enquiry received!");
                } else if (eventType === "quote.accepted") {
                  showNotification("⚡ Quote accepted! Job created.");
                } else if (eventType === "invoice.paid") {
                  showNotification("⚡ Payment recorded for invoice.");
                } else if (eventType === "invoice.overdue") {
                  showNotification("⚡ Invoice marked overdue.");
                } else if (eventType.startsWith("quote.")) {
                  showNotification("⚡ Quote updated live.");
                } else {
                  showNotification("⚡ Real-time updates applied.");
                }
              } else {
                showNotification("⚡ Live update applied.");
              }
            }
            lastFingerprintRef.current = data.fingerprint;
          }
        }
      } catch (err) {
        console.warn("Live status poll failed:", err);
      } finally {
        setIsSyncing(false);
        isPollingRef.current = false;
      }
    },
    [router, showNotification]
  );

  const triggerManualSync = useCallback(async () => {
    await performSync("⚡ Manual sync completed.", true);
    router.refresh();
  }, [performSync, router]);

  // 1. Cross-tab instant communication via BroadcastChannel
  useEffect(() => {
    const unsubscribe = subscribeToLiveEvents((event) => {
      if (event.type === "LEAD_CREATED") {
        performSync("⚡ New enquiry received from customer!", true);
        router.refresh();
      } else if (event.type === "QUOTE_ACCEPTED") {
        performSync("⚡ Customer accepted quote!", true);
        router.refresh();
      } else if (event.type === "QUOTE_DECLINED") {
        performSync("⚡ Customer declined quote.", true);
        router.refresh();
      } else {
        performSync("⚡ Live update received.", true);
        router.refresh();
      }
    });

    return () => {
      unsubscribe();
    };
  }, [performSync, router]);

  // 2. Background polling (staggered with jitter to avoid synchronized load spikes) and focus listeners
  useEffect(() => {
    const initialJitter = 3000 + Math.floor(Math.random() * 3500);
    const intervalJitter = Math.floor(Math.random() * 6000);

    const initialTimer = setTimeout(() => {
      if (typeof document === "undefined" || !document.hidden) {
        performSync();
      }
    }, initialJitter);

    const interval = setInterval(() => {
      if (typeof document !== "undefined" && !document.hidden) {
        performSync();
      }
    }, pollIntervalMs + intervalJitter);

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        performSync();
      }
    };

    const handleFocus = () => {
      if (typeof document === "undefined" || !document.hidden) {
        performSync();
      }
    };

    window.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
      window.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
      }
    };
  }, [performSync, pollIntervalMs]);

  return (
    <LiveContext.Provider
      value={{
        isLive,
        isSyncing,
        lastSyncTime,
        triggerManualSync,
        notification,
        clearNotification,
      }}
    >
      {children}

      {/* Floating Live Notification Toast */}
      {notification && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-3 right-3 sm:left-auto sm:right-6 sm:max-w-sm z-50 flex items-center justify-between gap-3 px-4 py-3 bg-[var(--color-surface)] text-[var(--color-text)] rounded-xl shadow-xl border border-[var(--color-primary)]/40 transition-all animate-bounce-short"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-6 h-6 rounded-full bg-[var(--color-primary)] flex items-center justify-center text-white shrink-0">
              <Zap className="w-3.5 h-3.5 fill-current" />
            </div>
            <span className="text-xs sm:text-sm font-semibold text-[var(--color-text)] truncate">
              {notification}
            </span>
          </div>
          <button
            type="button"
            onClick={clearNotification}
            className="p-1 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] transition-colors shrink-0 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </LiveContext.Provider>
  );
}
