"use client";

export const OFFLINE_QUEUE_KEY = "settlevo_offline_queue";

export interface OfflineQueuedAction {
  id: string;
  endpoint: string;
  method: "POST" | "PATCH";
  body: Record<string, unknown>;
  label: string;
  createdAt: string;
}

function notifyQueueUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("settlevo:offline-queue-updated"));
  }
}

export function getOfflineQueue(): OfflineQueuedAction[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueuedAction[]) : [];
  } catch {
    return [];
  }
}

function saveOfflineQueue(items: OfflineQueuedAction[]) {
  if (typeof window === "undefined") return;
  try {
    if (items.length === 0) {
      localStorage.removeItem(OFFLINE_QUEUE_KEY);
    } else {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
    }
  } catch {
    // Ignore storage quota errors
  }
  notifyQueueUpdated();
}

export function enqueueOfflineAction(
  action: Omit<OfflineQueuedAction, "id" | "createdAt">
): OfflineQueuedAction {
  const item: OfflineQueuedAction = {
    ...action,
    id: `offline_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  };
  const current = getOfflineQueue();
  saveOfflineQueue([...current, item]);
  return item;
}

export function clearOfflineQueue() {
  saveOfflineQueue([]);
}

export function removeOfflineAction(id: string) {
  const current = getOfflineQueue();
  saveOfflineQueue(current.filter((item) => item.id !== id));
}

export function notifyClearPrivateServiceWorkerCache() {
  clearOfflineQueue();
  if (typeof navigator !== "undefined" && navigator.serviceWorker?.controller) {
    navigator.serviceWorker.controller.postMessage({
      type: "SETTLEVO_CLEAR_PRIVATE_CACHE",
    });
  }
}

export async function flushOfflineQueue(): Promise<{
  synced: number;
  failed: number;
  remaining: number;
}> {
  if (typeof window === "undefined" || !navigator.onLine) {
    const remaining = getOfflineQueue().length;
    return { synced: 0, failed: 0, remaining };
  }

  const queue = getOfflineQueue();
  if (queue.length === 0) {
    return { synced: 0, failed: 0, remaining: 0 };
  }

  let synced = 0;
  let failed = 0;
  const remainingItems: OfflineQueuedAction[] = [];

  for (let i = 0; i < queue.length; i++) {
    const item = queue[i];
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer =
      controller && typeof window !== "undefined" && typeof window.setTimeout === "function"
        ? window.setTimeout(() => controller.abort(), 15_000)
        : undefined;

    try {
      const res = await fetch(item.endpoint, {
        method: item.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item.body),
        ...(controller ? { signal: controller.signal } : {}),
      });

      if (res.ok || res.status === 409 || res.status === 422 || res.status === 404) {
        // Replayed cleanly or server terminally rejected duplicate/invalid payload
        synced++;
      } else if (res.status === 401 || res.status === 403) {
        // Pause flush cleanly if auth expired so user can sign back in without losing queued work
        remainingItems.push(...queue.slice(i));
        failed++;
        break;
      } else {
        remainingItems.push(item);
        failed++;
      }
    } catch {
      // Network dropped mid-sync: preserve remaining items safely
      remainingItems.push(...queue.slice(i));
      failed++;
      break;
    } finally {
      if (timer !== undefined && typeof window !== "undefined" && typeof window.clearTimeout === "function") {
        window.clearTimeout(timer);
      }
    }
  }

  saveOfflineQueue(remainingItems);
  return { synced, failed, remaining: remainingItems.length };
}
