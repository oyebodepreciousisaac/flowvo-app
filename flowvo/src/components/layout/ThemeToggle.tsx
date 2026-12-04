"use client";

import React, { useSyncExternalStore } from "react";
import { Sun, Moon } from "lucide-react";

type ThemePreference = "light" | "dark";

function applyTheme(pref: ThemePreference) {
  document.documentElement.setAttribute("data-theme", pref);
}

function subscribeTheme(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener("settlevo:theme-change", cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener("settlevo:theme-change", cb);
  };
}

function getThemeSnapshot(): ThemePreference {
  const attr = document.documentElement.getAttribute("data-theme");
  if (attr === "dark" || attr === "light") return attr;
  const stored =
    localStorage.getItem("settlevo-theme") ?? localStorage.getItem("flowvo-theme");
  if (stored === "dark" || stored === "light") return stored;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function ThemeToggle() {
  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    () => "light" as ThemePreference
  );

  function toggle() {
    const next: ThemePreference = theme === "light" ? "dark" : "light";
    localStorage.setItem("settlevo-theme", next);
    applyTheme(next);
    window.dispatchEvent(new CustomEvent("settlevo:theme-change"));
  }

  const isDark = theme === "dark";

  return (
    <button
      onClick={toggle}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className="flex items-center justify-center w-8 h-8 rounded-[var(--radius-md)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] transition-colors"
    >
      {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  );
}
