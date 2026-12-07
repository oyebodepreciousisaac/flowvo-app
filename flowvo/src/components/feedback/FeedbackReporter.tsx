"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  Bug,
  CheckCircle2,
  Lightbulb,
  MessageSquare,
  MessageSquarePlus,
  Smartphone,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import {
  createShakeDetectorState,
  evaluateShakeMotion,
} from "@/lib/shake-detector";

type FeedbackCategory = "BUG" | "FEATURE" | "UX" | "GENERAL" | "TESTIMONIAL";
type TriggerSource = "BUTTON" | "SHAKE";

interface SubmittedFeedbackItem {
  id: string;
  category: string;
  title: string;
  message: string;
  triggerSource: string;
  pagePath: string | null;
  status: string;
  createdAt: string;
}

const CATEGORIES: Array<{
  key: FeedbackCategory;
  label: string;
  placeholder: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: "BUG",
    label: "Bug report",
    placeholder: "What went wrong and what were you tapping?",
    icon: Bug,
  },
  {
    key: "FEATURE",
    label: "Feature request",
    placeholder: "What feature would help your business most?",
    icon: Lightbulb,
  },
  {
    key: "UX",
    label: "Confusing / UX",
    placeholder: "Which screen or button felt unclear or slow?",
    icon: Sparkles,
  },
  {
    key: "GENERAL",
    label: "General",
    placeholder: "Share any thought or suggestion...",
    icon: MessageSquare,
  },
  {
    key: "TESTIMONIAL",
    label: "Review / Story",
    placeholder: "How has Settlevo helped your business so far?",
    icon: Star,
  },
];

const SHAKE_STORAGE_KEY = "settlevo:shake-to-report";

interface DeviceMotionConstructorWithPermission {
  requestPermission?: () => Promise<"granted" | "denied">;
}

function getDeviceMotionConstructor(): DeviceMotionConstructorWithPermission | null {
  if (typeof window === "undefined" || !("DeviceMotionEvent" in window)) {
    return null;
  }
  return window.DeviceMotionEvent as unknown as DeviceMotionConstructorWithPermission;
}

function getSafeDeviceSummary(): string {
  if (typeof window === "undefined") return "Unknown";
  const width = window.innerWidth;
  const height = window.innerHeight;
  const standalone =
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  const touch = navigator.maxTouchPoints > 0 ? "Touch" : "Desktop";
  return `${touch} · ${width}x${height} · ${standalone ? "PWA" : "Browser"}`;
}

export function FeedbackTriggerButton({
  variant = "icon",
  className = "",
}: {
  variant?: "icon" | "sidebar";
  className?: string;
}) {
  const handleClick = () => {
    window.dispatchEvent(
      new CustomEvent("settlevo:open-feedback", {
        detail: { source: "BUTTON" satisfies TriggerSource },
      })
    );
  };

  if (variant === "sidebar") {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={`w-full flex items-center gap-3 px-3 py-2 rounded-[var(--radius-md)] text-sm font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text)] transition-colors cursor-pointer ${className}`}
      >
        <MessageSquarePlus className="w-4 h-4 shrink-0 text-[var(--color-text-muted)]" />
        <span>Feedback &amp; Bugs</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`p-2 rounded-full text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] hover:bg-[var(--color-surface-muted)] transition-colors cursor-pointer ${className}`}
      title="Feedback & Bug Report (or shake phone)"
      aria-label="Open Feedback and Bug Report"
    >
      <MessageSquarePlus className="w-4 h-4" />
    </button>
  );
}

export function FeedbackReporter() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"compose" | "history">("compose");
  const [triggerSource, setTriggerSource] = useState<TriggerSource>("BUTTON");
  const [category, setCategory] = useState<FeedbackCategory>("BUG");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedOk, setSubmittedOk] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<SubmittedFeedbackItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [shakeEnabled, setShakeEnabled] = useState(() => {
    if (typeof window === "undefined") return true;
    try {
      return window.localStorage.getItem(SHAKE_STORAGE_KEY) !== "false";
    } catch {
      return true;
    }
  });
  const [needsIosMotionPermission, setNeedsIosMotionPermission] = useState(() => {
    const dm = getDeviceMotionConstructor();
    return Boolean(dm && typeof dm.requestPermission === "function");
  });
  const shakeStateRef = useRef(createShakeDetectorState());

  const openModal = useCallback((source: TriggerSource, initialCat?: FeedbackCategory) => {
    setTriggerSource(source);
    if (initialCat) {
      setCategory(initialCat);
    } else if (source === "SHAKE") {
      setCategory("BUG");
    }
    setSubmittedOk(false);
    setErrorMsg(null);
    setView("compose");
    setOpen(true);
  }, []);

  // Listen for manual button opens
  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ source?: TriggerSource; category?: FeedbackCategory }>).detail;
      openModal(detail?.source || "BUTTON", detail?.category);
    };
    window.addEventListener("settlevo:open-feedback", handler);
    return () => window.removeEventListener("settlevo:open-feedback", handler);
  }, [openModal]);

  // Listen for Shake-to-Report-Bug (DeviceMotion)
  useEffect(() => {
    if (!shakeEnabled || open) return;
    if (typeof window === "undefined" || !("DeviceMotionEvent" in window)) return;

    const handleMotion = (event: DeviceMotionEvent) => {
      const acc = event.acceleration;
      const accG = event.accelerationIncludingGravity;

      let x = 0;
      let y = 0;
      let z = 0;
      let hasGravityIncluded = false;

      if (acc && acc.x !== null && acc.y !== null && acc.z !== null) {
        x = acc.x;
        y = acc.y;
        z = acc.z;
        hasGravityIncluded = false;
      } else if (accG && accG.x !== null && accG.y !== null && accG.z !== null) {
        x = accG.x;
        y = accG.y;
        z = accG.z;
        hasGravityIncluded = true;
      } else {
        return;
      }

      const triggered = evaluateShakeMotion(shakeStateRef.current, {
        x,
        y,
        z,
        hasGravityIncluded,
        timestampMs: Date.now(),
      });

      if (triggered) {
        try {
          if (typeof navigator !== "undefined" && "vibrate" in navigator) {
            navigator.vibrate([40, 40, 40]);
          }
        } catch {
          // Ignore vibration restrictions
        }
        openModal("SHAKE", "BUG");
      }
    };

    window.addEventListener("devicemotion", handleMotion);
    return () => window.removeEventListener("devicemotion", handleMotion);
  }, [shakeEnabled, open, openModal]);

  // Escape key closes modal
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await fetch("/api/feedback");
      if (res.ok) {
        const data = await res.json();
        setHistory(Array.isArray(data.items) ? data.items : []);
      }
    } catch {
      // Ignore transient errors
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleToggleShake = async () => {
    const next = !shakeEnabled;
    if (next) {
      const dm = getDeviceMotionConstructor();
      if (dm && typeof dm.requestPermission === "function") {
        try {
          const result = await dm.requestPermission();
          setNeedsIosMotionPermission(result !== "granted");
          if (result !== "granted") {
            setErrorMsg("Motion permission was denied in Safari settings.");
            return;
          }
        } catch {
          setErrorMsg("Unable to enable motion sensor on this browser.");
          return;
        }
      }
    }
    setShakeEnabled(next);
    try {
      window.localStorage.setItem(SHAKE_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage error
    }
  };

  const handleEnableIosShake = async () => {
    const dm = getDeviceMotionConstructor();
    if (!dm || typeof dm.requestPermission !== "function") return;
    try {
      const result = await dm.requestPermission();
      setNeedsIosMotionPermission(result !== "granted");
      if (result === "granted") {
        setShakeEnabled(true);
        window.localStorage.setItem(SHAKE_STORAGE_KEY, "true");
      } else {
        setErrorMsg("Motion permission was declined.");
      }
    } catch {
      setErrorMsg("Could not request motion permission.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (title.trim().length < 3) {
      setErrorMsg("Please enter a short summary (at least 3 characters).");
      return;
    }
    if (message.trim().length < 5) {
      setErrorMsg("Please share a few details (at least 5 characters).");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          title: title.trim(),
          message: message.trim(),
          triggerSource,
          pagePath: pathname || "/",
          deviceInfo: getSafeDeviceSummary(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not send feedback. Please try again.");
        setSubmitting(false);
        return;
      }

      setSubmittedOk(true);
      setTitle("");
      setMessage("");
      setSubmitting(false);
    } catch {
      setErrorMsg("Connection issue. Please check your network and try again.");
      setSubmitting(false);
    }
  };

  if (!open) return null;

  const activeCategoryConfig =
    CATEGORIES.find((c) => c.key === category) || CATEGORIES[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settlevo-feedback-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="w-full sm:max-w-lg bg-[var(--color-surface)] border border-[var(--color-border)] rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[var(--color-border)]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2
                id="settlevo-feedback-title"
                className="text-base font-bold text-[var(--color-text)]"
              >
                {triggerSource === "SHAKE" ? "Report a Bug" : "Feedback & Bug Report"}
              </h2>
              {triggerSource === "SHAKE" && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 text-[10px] font-bold">
                  <Smartphone className="w-3 h-3" />
                  Shake detected
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--color-text-muted)]">
              Tell us what broke, what felt confusing, or what you want next.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close feedback modal"
            className="p-2 rounded-full text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Switcher: Compose vs My Reports */}
        <div className="px-4 sm:px-5 pt-3 flex items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-[var(--color-surface-muted)] p-1 border border-[var(--color-border)]">
            <button
              type="button"
              onClick={() => setView("compose")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                view === "compose"
                  ? "bg-[var(--color-surface)] text-[var(--color-text)] shadow-2xs"
                  : "text-[var(--color-text-secondary)]"
              }`}
            >
              New Report
            </button>
            <button
              type="button"
              onClick={() => {
                setView("history");
                void loadHistory();
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                view === "history"
                  ? "bg-[var(--color-surface)] text-[var(--color-text)] shadow-2xs"
                  : "text-[var(--color-text-secondary)]"
              }`}
            >
              My Reports
            </button>
          </div>

          <button
            type="button"
            onClick={handleToggleShake}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
              shakeEnabled
                ? "border-[var(--color-primary)]/40 bg-[var(--color-primary-subtle)] text-[var(--color-primary)]"
                : "border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-muted)]"
            }`}
            title="Toggle shake device to open bug report"
          >
            <Smartphone className="w-3 h-3" />
            <span>Shake-to-report: {shakeEnabled ? "On" : "Off"}</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {needsIosMotionPermission && (
            <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[var(--color-surface-muted)] border border-[var(--color-border)] text-xs">
              <span className="text-[var(--color-text-secondary)]">
                Using iPhone? Tap once to allow shake-to-report.
              </span>
              <button
                type="button"
                onClick={handleEnableIosShake}
                className="px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white font-semibold shrink-0 cursor-pointer"
              >
                Enable Shake
              </button>
            </div>
          )}

          {view === "history" ? (
            <div className="space-y-2.5">
              {loadingHistory ? (
                <p className="text-xs text-[var(--color-text-muted)] py-6 text-center">
                  Loading your recent submissions...
                </p>
              ) : history.length === 0 ? (
                <p className="text-xs text-[var(--color-text-muted)] py-6 text-center">
                  You haven&apos;t submitted any feedback or bug reports yet.
                </p>
              ) : (
                history.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-primary)]">
                        {item.category}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          item.status === "RESOLVED"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                            : item.status === "REVIEWED"
                            ? "bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-300"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[var(--color-text)]">{item.title}</p>
                    <p className="text-xs text-[var(--color-text-secondary)] line-clamp-3">
                      {item.message}
                    </p>
                  </div>
                ))
              )}
            </div>
          ) : submittedOk ? (
            <div className="py-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-300 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-[var(--color-text)]">
                Thank you — received!
              </h3>
              <p className="text-xs text-[var(--color-text-secondary)] max-w-xs mx-auto">
                Your note has been logged directly for the Settlevo team to review.
              </p>
              <div className="flex items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubmittedOk(false)}
                  className="px-4 py-2 rounded-xl border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text)] cursor-pointer"
                >
                  Send Another
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white text-xs font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Category Pills */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Category
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map((cat) => {
                    const Icon = cat.icon;
                    const active = category === cat.key;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setCategory(cat.key)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                            : "border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-secondary)] hover:border-[var(--color-primary)]"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Short Summary */}
              <div className="space-y-1">
                <label
                  htmlFor="feedback-title"
                  className="block text-xs font-semibold text-[var(--color-text-secondary)]"
                >
                  Short summary
                </label>
                <input
                  id="feedback-title"
                  type="text"
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    category === "BUG"
                      ? "e.g. Quote button didn't respond on phone"
                      : "e.g. Add quick WhatsApp copy button"
                  }
                  className="w-full h-10 px-3 text-sm rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--color-border-focus)]/30"
                />
              </div>

              {/* Details */}
              <div className="space-y-1">
                <label
                  htmlFor="feedback-message"
                  className="block text-xs font-semibold text-[var(--color-text-secondary)]"
                >
                  Details
                </label>
                <textarea
                  id="feedback-message"
                  rows={4}
                  maxLength={2000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={activeCategoryConfig.placeholder}
                  className="w-full p-3 text-sm rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--color-border-focus)]/30 resize-y"
                />
              </div>

              {/* Auto-captured context */}
              <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)] bg-[var(--color-surface-muted)] px-3 py-2 rounded-xl">
                <span className="truncate">
                  Page: <strong className="font-mono text-[var(--color-text-secondary)]">{pathname || "/"}</strong>
                </span>
                <span className="shrink-0 ml-2">Auto-attached</span>
              </div>

              {errorMsg && (
                <p className="text-xs font-semibold text-[var(--color-error)] bg-[var(--color-error-bg)] px-3 py-2 rounded-xl">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] disabled:opacity-60 text-white text-sm font-bold transition-colors cursor-pointer"
              >
                {submitting ? "Sending..." : "Send Report"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
