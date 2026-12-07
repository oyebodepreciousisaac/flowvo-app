"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

type ThemeChoice = "system" | "light" | "dark";

function resolveEffectiveTheme(choice: ThemeChoice): "light" | "dark" {
  if (choice === "dark" || choice === "light") return choice;
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyThemeChoice(choice: ThemeChoice) {
  const effective = resolveEffectiveTheme(choice);
  document.documentElement.setAttribute("data-theme", effective);
}

function getStoredChoice(): ThemeChoice {
  if (typeof window === "undefined") return "system";
  try {
    const stored =
      localStorage.getItem("settlevo-theme") ?? localStorage.getItem("flowvo-theme");
    if (stored === "dark" || stored === "light") return stored;
  } catch {
    // Ignore storage access restrictions
  }
  return "system";
}

function subscribeTheme(cb: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onMediaChange = () => {
    if (getStoredChoice() === "system") {
      applyThemeChoice("system");
    }
    cb();
  };
  window.addEventListener("storage", cb);
  window.addEventListener("settlevo:theme-change", cb);
  media.addEventListener("change", onMediaChange);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener("settlevo:theme-change", cb);
    media.removeEventListener("change", onMediaChange);
  };
}

interface ThemeToggleProps {
  showLabel?: boolean;
}

export function ThemeToggle({ showLabel = false }: ThemeToggleProps) {
  const choice = useSyncExternalStore(
    subscribeTheme,
    getStoredChoice,
    () => "system" as ThemeChoice
  );

  useEffect(() => {
    applyThemeChoice(choice);
  }, [choice]);

  function cycleTheme() {
    const next: ThemeChoice =
      choice === "system" ? "light" : choice === "light" ? "dark" : "system";
    try {
      if (next === "system") {
        localStorage.removeItem("settlevo-theme");
        localStorage.removeItem("flowvo-theme");
      } else {
        localStorage.setItem("settlevo-theme", next);
      }
    } catch {
      // Ignore storage access restrictions
    }
    applyThemeChoice(next);
    window.dispatchEvent(new CustomEvent("settlevo:theme-change"));
  }

  const nextLabel =
    choice === "system"
      ? "Theme: System (tap for Light)"
      : choice === "light"
      ? "Theme: Light (tap for Dark)"
      : "Theme: Dark (tap for System)";

  const shortLabel =
    choice === "system" ? "System" : choice === "light" ? "Light" : "Dark";

  const icon =
    choice === "dark" ? (
      <Moon className="w-4 h-4 shrink-0" />
    ) : choice === "light" ? (
      <Sun className="w-4 h-4 shrink-0" />
    ) : (
      <Monitor className="w-4 h-4 shrink-0" />
    );

  if (showLabel) {
    return (
      <button
        type="button"
        onClick={cycleTheme}
        title={nextLabel}
        aria-label={nextLabel}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] hover:bg-[var(--color-border)]/40 text-xs font-semibold text-[var(--color-text)] transition-colors cursor-pointer"
      >
        {icon}
        <span className="hidden sm:inline">{shortLabel}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={cycleTheme}
      title={nextLabel}
      aria-label={nextLabel}
      className="flex items-center justify-center w-8 h-8 rounded-[var(--radius-md)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] transition-colors cursor-pointer"
    >
      {icon}
    </button>
  );
}
