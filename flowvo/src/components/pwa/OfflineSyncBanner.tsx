"use client";

import React, { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, RefreshCw, WifiOff } from "lucide-react";
import { flushOfflineQueue, getOfflineQueue } from "@/lib/offline-queue";

function subscribeOnlineStatus(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function subscribeQueueCount(callback: () => void) {
  window.addEventListener("settlevo:offline-queue-updated", callback);
  return () => window.removeEventListener("settlevo:offline-queue-updated", callback);
}

export function OfflineSyncBanner() {
  const router = useRouter();
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    () => navigator.onLine,
    () => true
  );
  const pendingCount = useSyncExternalStore(
    subscribeQueueCount,
    () => getOfflineQueue().length,
    () => 0
  );

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncedNotice, setSyncedNotice] = useState<string | null>(null);

  const syncPendingActions = useCallback(async () => {
    if (typeof window === "undefined" || !navigator.onLine) return;
    const count = getOfflineQueue().length;
    if (count === 0) return;

    setIsSyncing(true);
    try {
      const result = await flushOfflineQueue();
      if (result.synced > 0) {
        setSyncedNotice(
          `Synced ${result.synced} offline ${result.synced === 1 ? "update" : "updates"}`
        );
        router.refresh();
        window.dispatchEvent(new CustomEvent("settlevo:live-sync-trigger"));
        window.setTimeout(() => setSyncedNotice(null), 4000);
      }
    } finally {
      setIsSyncing(false);
    }
  }, [router]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const timer = window.setTimeout(() => {
      if (navigator.onLine && getOfflineQueue().length > 0) {
        void syncPendingActions();
      }
    }, 0);

    const handleOnline = () => {
      void syncPendingActions();
    };
    window.addEventListener("online", handleOnline);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", handleOnline);
    };
  }, [syncPendingActions]);

  if (isOnline && pendingCount === 0 && !syncedNotice) {
    return null;
  }

  return (
    <div className="mb-4">
      {!isOnline ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <WifiOff className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              <strong>Offline mode:</strong> Viewing cached workspace.
              {pendingCount > 0
                ? ` ${pendingCount} ${pendingCount === 1 ? "change" : "changes"} queued to auto-sync when online.`
                : " You can still add new requests and update completed work — they will sync automatically when signal returns."}
            </span>
          </div>
        </div>
      ) : pendingCount > 0 ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-xs"
        >
          <div className="flex items-center gap-2 text-[var(--color-text-secondary)]">
            <RefreshCw className={`w-4 h-4 text-[var(--color-primary)] ${isSyncing ? "animate-spin" : ""}`} />
            <span>
              {isSyncing
                ? `Syncing ${pendingCount} offline update(s)...`
                : `${pendingCount} offline update(s) ready to sync.`}
            </span>
          </div>
          <button
            type="button"
            disabled={isSyncing}
            onClick={() => void syncPendingActions()}
            className="px-3 py-1 rounded-lg bg-[var(--color-primary)] text-white font-semibold hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
          >
            {isSyncing ? "Syncing..." : "Sync Now"}
          </button>
        </div>
      ) : syncedNotice ? (
        <div
          role="status"
          className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800/50 bg-[var(--color-success-bg)] text-[var(--color-primary)] text-xs font-medium"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{syncedNotice}</span>
        </div>
      ) : null}
    </div>
  );
}
