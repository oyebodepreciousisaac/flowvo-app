"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Bell,
  BellOff,
  BellRing,
  Briefcase,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  FileText,
  Mail,
  MessageCircle,
  Receipt,
  Send,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import type { FormattedNotification } from "@/lib/notification-format";

interface ReminderItem {
  id: string;
  type: "invoice" | "quote";
  targetId: string;
  title: string;
  subtitle: string;
  isUrgent: boolean;
  hasPhone: boolean;
  href: string;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function formatTimeAgo(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"updates" | "reminders">("updates");
  const [notifications, setNotifications] = useState<FormattedNotification[]>([]);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Outside-app Web Push state
  const [pushConfigured, setPushConfigured] = useState(false);
  const [pushPublicKey, setPushPublicKey] = useState<string | null>(null);
  const [pushEnabledOnDevice, setPushEnabledOnDevice] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.notifications)) {
        setNotifications(data.notifications);
      }
      if (typeof data.unreadCount === "number") {
        setUnreadCount(data.unreadCount);
      }
      if (Array.isArray(data.reminders)) {
        setReminders(data.reminders);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const loadPushStatus = useCallback(async () => {
    if (typeof window === "undefined") return;
    try {
      const res = await fetch("/api/notifications/push", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setPushConfigured(Boolean(data.configured));
        setPushPublicKey(data.publicKey || null);
      }
      if ("serviceWorker" in navigator && "PushManager" in window) {
        const reg = await navigator.serviceWorker.getRegistration();
        const existingSub = reg ? await reg.pushManager.getSubscription() : null;
        setPushEnabledOnDevice(Boolean(existingSub));
      }
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadNotifications();
      void loadPushStatus();
    }, 300);

    const interval = window.setInterval(() => {
      if (typeof document === "undefined" || !document.hidden) {
        void loadNotifications();
      }
    }, 20000);

    return () => {
      window.clearTimeout(t);
      window.clearInterval(interval);
    };
  }, [loadNotifications, loadPushStatus]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open]);

  function flashMessage(msg: string) {
    setFeedbackMsg(msg);
    window.setTimeout(() => {
      setFeedbackMsg((prev) => (prev === msg ? null : prev));
    }, 3500);
  }

  async function handleDismissOne(id: string, e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();

    const prevList = notifications;
    const removed = prevList.find((n) => n.id === id);
    setNotifications((curr) => curr.filter((n) => n.id !== id));
    if (removed && !removed.read) {
      setUnreadCount((c) => Math.max(0, c - 1));
    }

    try {
      const res = await fetch(`/api/notifications/${id}`, { method: "DELETE" });
      if (!res.ok) {
        setNotifications(prevList);
        if (removed && !removed.read) {
          setUnreadCount((c) => c + 1);
        }
      }
    } catch {
      setNotifications(prevList);
    }
  }

  async function handleMarkRead(id: string) {
    setNotifications((curr) =>
      curr.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    setUnreadCount((c) => Math.max(0, c - 1));
    try {
      await fetch(`/api/notifications/${id}`, { method: "PATCH" });
    } catch {
      // Ignore
    }
  }

  async function handleBatchAction(action: "mark_all_read" | "clear_all") {
    const prevList = notifications;
    const prevUnread = unreadCount;

    if (action === "clear_all") {
      setNotifications([]);
      setUnreadCount(0);
    } else {
      setNotifications((curr) => curr.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    }

    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        setNotifications(prevList);
        setUnreadCount(prevUnread);
      }
    } catch {
      setNotifications(prevList);
      setUnreadCount(prevUnread);
    }
  }

  async function handleSendReminder(
    item: ReminderItem,
    channel: "email" | "whatsapp"
  ) {
    setBusyId(`${item.id}-${channel}`);
    try {
      const res = await fetch("/api/notifications/remind", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: item.type,
          targetId: item.targetId,
          channel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        flashMessage(data.error || "Could not send reminder.");
        return;
      }

      if (channel === "whatsapp" && data.whatsappUrl) {
        window.open(data.whatsappUrl, "_blank", "noopener,noreferrer");
        flashMessage("WhatsApp reminder opened.");
      } else {
        flashMessage("Reminder email sent.");
      }
      void loadNotifications();
    } catch {
      flashMessage("Network error sending reminder.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleTogglePhoneAlerts() {
    if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      flashMessage("This browser does not support push alerts.");
      return;
    }

    setPushBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();

      if (existing) {
        const endpoint = existing.endpoint;
        await existing.unsubscribe();
        await fetch("/api/notifications/push", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint }),
        });
        setPushEnabledOnDevice(false);
        flashMessage("Phone alerts turned off on this device.");
        return;
      }

      if (!pushConfigured || !pushPublicKey) {
        flashMessage("Phone alerts are not configured on the server yet.");
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        flashMessage("Permission blocked. Allow notifications in browser settings.");
        return;
      }

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(pushPublicKey),
      });

      const subJson = sub.toJSON();
      const saveRes = await fetch("/api/notifications/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscription: {
            endpoint: subJson.endpoint,
            keys: subJson.keys,
          },
        }),
      });

      if (saveRes.ok) {
        setPushEnabledOnDevice(true);
        flashMessage("Phone alerts turned on for this device!");
      } else {
        flashMessage("Could not save device notification subscription.");
      }
    } catch {
      flashMessage("Could not update phone alert permissions.");
    } finally {
      setPushBusy(false);
    }
  }

  function getIcon(eventType: string) {
    if (eventType.includes("paid")) {
      return <Receipt className="w-3.5 h-3.5 text-emerald-600" />;
    }
    if (eventType.includes("accepted")) {
      return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />;
    }
    if (eventType.includes("lead")) {
      return <UserPlus className="w-3.5 h-3.5 text-blue-600" />;
    }
    if (eventType.includes("quote")) {
      return <FileText className="w-3.5 h-3.5 text-purple-600" />;
    }
    return <Briefcase className="w-3.5 h-3.5 text-[var(--color-primary)]" />;
  }

  const badgeTotal = unreadCount + reminders.filter((r) => r.isUrgent).length;

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Button */}
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => {
            const next = !prev;
            if (next) void loadNotifications();
            return next;
          });
        }}
        className="relative p-2 rounded-full text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] transition-colors cursor-pointer"
        title="Notifications & Reminders"
        aria-label="Notifications & Reminders"
      >
        <Bell className="w-4 h-4" />
        {badgeTotal > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
            {badgeTotal > 9 ? "9+" : badgeTotal}
          </span>
        )}
      </button>

      {/* Dropdown Popup */}
      {open && (
        <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-14 sm:top-auto sm:mt-2 sm:w-96 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-modal)] z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
          {/* Header */}
          <div className="px-4 py-3 border-b border-[var(--color-border)] flex items-center justify-between bg-[var(--color-surface-muted)]/50">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-text)]">
                Alerts &amp; Reminders
              </span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
                  {unreadCount} new
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[var(--color-text-muted)] hover:text-[var(--color-text)] p-1 cursor-pointer"
              aria-label="Close notifications"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Tabs */}
          <div className="grid grid-cols-2 border-b border-[var(--color-border)] text-xs font-semibold bg-[var(--color-surface)]">
            <button
              type="button"
              onClick={() => setActiveTab("updates")}
              className={`py-2.5 text-center transition-colors cursor-pointer ${
                activeTab === "updates"
                  ? "text-[var(--color-primary)] border-b-2 border-[var(--color-primary)]"
                  : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
              }`}
            >
              Updates ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("reminders")}
              className={`py-2.5 text-center transition-colors cursor-pointer ${
                activeTab === "reminders"
                  ? "text-[var(--color-primary)] border-b-2 border-[var(--color-primary)]"
                  : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
              }`}
            >
              Send Reminder ({reminders.length})
            </button>
          </div>

          {/* Feedback banner */}
          {feedbackMsg && (
            <div className="px-4 py-2 text-[11px] font-medium bg-[var(--color-primary-subtle)] text-[var(--color-primary)] border-b border-[var(--color-border)] flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{feedbackMsg}</span>
            </div>
          )}

          {/* Tab 1: Updates */}
          {activeTab === "updates" && (
            <>
              {notifications.length > 0 && (
                <div className="px-4 py-2 border-b border-[var(--color-border)] flex items-center justify-between text-[11px] bg-[var(--color-surface-muted)]/20">
                  <button
                    type="button"
                    onClick={() => void handleBatchAction("mark_all_read")}
                    className="inline-flex items-center gap-1 font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Mark all read</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBatchAction("clear_all")}
                    className="inline-flex items-center gap-1 font-medium text-[var(--color-text-muted)] hover:text-[var(--color-error)] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear all</span>
                  </button>
                </div>
              )}

              <div className="max-h-[340px] overflow-y-auto divide-y divide-[var(--color-border)]">
                {notifications.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[var(--color-text-muted)]">
                    All caught up — no unread alerts.
                  </div>
                ) : (
                  notifications.map((act) => {
                    const timeAgo = formatTimeAgo(new Date(act.occurredAt));

                    return (
                      <div
                        key={act.id}
                        className={`p-3.5 flex items-start gap-2.5 transition-colors hover:bg-[var(--color-surface-muted)]/60 ${
                          !act.read ? "bg-[var(--color-primary-subtle)]/20" : ""
                        }`}
                      >
                        <Link
                          href={act.targetUrl}
                          onClick={() => {
                            if (!act.read) void handleMarkRead(act.id);
                            setOpen(false);
                          }}
                          className="flex items-start gap-3 flex-1 min-w-0"
                        >
                          <div className="p-1.5 rounded-lg bg-[var(--color-surface-muted)] border border-[var(--color-border)] shrink-0 mt-0.5">
                            {getIcon(act.eventType)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              {!act.read && (
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                              )}
                              <p className="text-xs font-semibold text-[var(--color-text)] truncate">
                                {act.title}
                              </p>
                            </div>
                            <p className="text-xs text-[var(--color-text-secondary)] leading-snug line-clamp-2 mt-0.5">
                              {act.message}
                            </p>
                            <span className="text-[10px] text-[var(--color-text-muted)] mt-1 flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5" />
                              <span>{timeAgo}</span>
                            </span>
                          </div>
                        </Link>

                        <button
                          type="button"
                          onClick={(e) => void handleDismissOne(act.id, e)}
                          className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-error)] hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors shrink-0 cursor-pointer"
                          title="Delete notification"
                          aria-label="Delete notification"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}

          {/* Tab 2: Send Reminders */}
          {activeTab === "reminders" && (
            <>
              <div className="px-4 py-2 border-b border-[var(--color-border)] bg-[var(--color-surface-muted)]/30 text-[11px] text-[var(--color-text-secondary)] flex items-center gap-1.5">
                <Send className="w-3 h-3 text-[var(--color-primary)] shrink-0" />
                <span>Automatic daily emails are on. Tap below to remind someone right now:</span>
              </div>

              <div className="max-h-[340px] overflow-y-auto divide-y divide-[var(--color-border)]">
                {reminders.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[var(--color-text-muted)]">
                    No unpaid invoices or waiting quotes need a reminder right now.
                  </div>
                ) : (
                  reminders.map((item) => (
                    <div key={item.id} className="p-3.5 space-y-2">
                      <Link
                        href={item.href}
                        onClick={() => setOpen(false)}
                        className="block group"
                      >
                        <p className="text-xs font-semibold text-[var(--color-text)] group-hover:text-[var(--color-primary)] truncate">
                          {item.title}
                        </p>
                        <p
                          className={`text-[11px] mt-0.5 ${
                            item.isUrgent
                              ? "text-[var(--color-error)] font-semibold"
                              : "text-[var(--color-text-secondary)]"
                          }`}
                        >
                          {item.subtitle}
                        </p>
                      </Link>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === `${item.id}-email`}
                          onClick={() => void handleSendReminder(item, "email")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] hover:bg-[var(--color-primary-subtle)] text-[11px] font-semibold text-[var(--color-text)] disabled:opacity-50 cursor-pointer"
                        >
                          <Mail className="w-3 h-3 text-[var(--color-primary)]" />
                          <span>
                            {busyId === `${item.id}-email` ? "Sending..." : "Email Reminder"}
                          </span>
                        </button>
                        {item.hasPhone && (
                          <button
                            type="button"
                            disabled={busyId === `${item.id}-whatsapp`}
                            onClick={() => void handleSendReminder(item, "whatsapp")}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 disabled:opacity-50 cursor-pointer"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>WhatsApp</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {/* Footer: Phone Push Notifications Opt-In */}
          <div className="p-3 bg-[var(--color-surface-muted)]/40 border-t border-[var(--color-border)] flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={pushBusy}
              onClick={() => void handleTogglePhoneAlerts()}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                pushEnabledOnDevice
                  ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                  : "bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
              }`}
            >
              {pushEnabledOnDevice ? (
                <>
                  <BellRing className="w-3.5 h-3.5" />
                  <span>Phone alerts ON</span>
                </>
              ) : (
                <>
                  <BellOff className="w-3.5 h-3.5" />
                  <span>Turn on phone alerts</span>
                </>
              )}
            </button>

            <Link
              href="/settings/automation"
              onClick={() => setOpen(false)}
              className="text-[11px] font-medium text-[var(--color-primary)] hover:underline"
            >
              Alert settings
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
