"use client";

import React, { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronDown, ChevronUp, RefreshCw, Trash2, WifiOff } from "lucide-react";
import {
  clearOfflineQueue,
  flushOfflineQueue,
  getOfflineQueue,
  removeOfflineAction,
  type OfflineQueuedAction,
} from "@/lib/offline-queue";

const EMPTY_QUEUE: OfflineQueuedAction[] = [];
let cachedRawQueue: string | null = null;
let cachedParsedQueue: OfflineQueuedAction[] = EMPTY_QUEUE;

function getQueueSnapshot(): OfflineQueuedAction[] {
  if (typeof window === "undefined") return EMPTY_QUEUE;
  try {
    const raw = localStorage.getItem("settlevo_offline_queue");
    if (raw === cachedRawQueue) return cachedParsedQueue;
    cachedRawQueue = raw;
    cachedParsedQueue = getOfflineQueue();
    return cachedParsedQueue;
  } catch {
    return EMPTY_QUEUE;
  }
}

function subscribeOnlineStatus(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function subscribeQueue(callback: () => void) {
  window.addEventListener("settlevo:offline-queue-updated", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("settlevo:offline-queue-updated", callback);
    window.removeEventListener("storage", callback);
  };
}

export function OfflineSyncBanner() {
  const router = useRouter();
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    () => navigator.onLine,
    () => true
  );
  const queuedItems = useSyncExternalStore(subscribeQueue, getQueueSnapshot, () => EMPTY_QUEUE);
  const pendingCount = queuedItems.length;

  const [isSyncing, setIsSyncing] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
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
    <div className="mb-4 space-y-2">
      {!isOnline ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <WifiOff className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              <strong>Offline mode:</strong> Viewing cached workspace.
              {pendingCount > 0
                ? ` ${pendingCount} ${pendingCount === 1 ? "change" : "changes"} saved on this device to auto-sync when online.`
                : " Add new requests or update completed work — Settlevo saves them offline and syncs automatically."}
            </span>
          </div>
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={() => setShowDetails((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100/80 dark:bg-amber-900/40 font-semibold hover:opacity-90 cursor-pointer shrink-0"
            >
              <span>{showDetails ? "Hide" : "View queue"}</span>
              {showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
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
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDetails((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--color-border)] text-[var(--color-text-secondary)] font-medium hover:bg-[var(--color-surface-hover)] cursor-pointer"
            >
              <span>{showDetails ? "Hide" : "Details"}</span>
              {showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => void syncPendingActions()}
              className="px-3 py-1 rounded-lg bg-[var(--color-primary)] text-white font-semibold hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
            >
              {isSyncing ? "Syncing..." : "Sync Now"}
            </button>
          </div>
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

      {showDetails && pendingCount > 0 && (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[var(--color-text)]">
              Saved on this device ({pendingCount})
            </span>
            <button
              type="button"
              onClick={() => clearOfflineQueue()}
              className="text-[11px] font-medium text-[var(--color-text-muted)] hover:text-[var(--color-error)] cursor-pointer"
            >
              Discard all
            </button>
          </div>
          <ul className="space-y-1.5 max-h-48 overflow-y-auto">
            {queuedItems.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)]"
              >
                <div className="min-w-0">
                  <div className="font-medium text-[var(--color-text)] truncate">{item.label}</div>
                  <div className="text-[11px] text-[var(--color-text-muted)]">
                    {new Date(item.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeOfflineAction(item.id)}
                  aria-label={`Remove queued action ${item.label}`}
                  className="p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-error)] hover:bg-red-50 dark:hover:bg-red-950/20 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
