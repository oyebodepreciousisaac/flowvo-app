"use client";

import { useState, type ReactNode } from "react";
import { notifyClearPrivateServiceWorkerCache } from "@/lib/offline-queue";

interface LogoutButtonProps {
  className?: string;
  children: ReactNode;
}

/**
 * Logs out via same-origin JSON POST, purges private PWA caches, and performs
 * a hard replace to /login so installed PWAs never follow stale redirects.
 */
export function LogoutButton({ className, children }: LogoutButtonProps) {
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleLogout() {
    if (isLoggingOut) return;
    setIsLoggingOut(true);

    try {
      notifyClearPrivateServiceWorkerCache();

      if (typeof window !== "undefined" && "caches" in window) {
        const cacheKeys = await window.caches.keys();
        await Promise.allSettled(
          cacheKeys
            .filter((name) => name.startsWith("settlevo-pages-") || name.startsWith("settlevo-data-"))
            .map((name) => window.caches.delete(name))
        );
      }

      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
    } catch {
      // Even offline, proceed to /login cleanly
    } finally {
      window.location.replace("/login");
    }
  }

  return (
    <form
      action="/api/auth/logout"
      method="POST"
      onSubmit={(e) => {
        e.preventDefault();
        void handleLogout();
      }}
    >
      <button type="submit" disabled={isLoggingOut} className={className}>
        {children}
      </button>
    </form>
  );
}
