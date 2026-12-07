/**
 * Native PWA Installation Utilities
 * Directly triggers the native OS app installation prompt (WebAPK on Android/Samsung,
 * native window install on Desktop Chrome/Edge).
 */

export const PWA_INSTALLED_STORAGE_KEY = "settlevo-pwa-installed";
export const PWA_DISMISSED_STORAGE_KEY = "settlevo-pwa-dismissed";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform?: string }>;
}

declare global {
  interface Window {
    __settlevoDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
    __settlevoInstallListenersBound?: boolean;
  }
}

export function markPwaInstalled(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage?.setItem(PWA_INSTALLED_STORAGE_KEY, "1");
  } catch {}
}

export function clearPwaInstalledMark(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage?.removeItem(PWA_INSTALLED_STORAGE_KEY);
  } catch {}
}

export function hasNativeInstallPrompt(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.__settlevoDeferredInstallPrompt);
}

export function isIosSafariDevice(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent.toLowerCase();
  return (
    /iphone|ipad|ipod/.test(ua) &&
    !(window as Window & { MSStream?: unknown }).MSStream
  );
}

export function isPwaInstalled(): boolean {
  if (typeof window === "undefined") return false;

  const isStandalone =
    Boolean(window.matchMedia?.("(display-mode: standalone)").matches) ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

  if (isStandalone) {
    markPwaInstalled();
    return true;
  }

  // If the browser fired beforeinstallprompt, the app is not currently installed.
  if (window.__settlevoDeferredInstallPrompt) {
    clearPwaInstalledMark();
    return false;
  }

  try {
    return window.localStorage?.getItem(PWA_INSTALLED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export async function checkNativeAppInstalled(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (isPwaInstalled()) return true;

  const navWithApps = window.navigator as Navigator & {
    getInstalledRelatedApps?: () => Promise<Array<{ platform?: string; url?: string; id?: string }>>;
  };

  if (typeof navWithApps.getInstalledRelatedApps !== "function") {
    return false;
  }

  try {
    const relatedApps = await navWithApps.getInstalledRelatedApps();
    if (Array.isArray(relatedApps) && relatedApps.length > 0) {
      markPwaInstalled();
      window.dispatchEvent(new CustomEvent("settlevo:pwa-installed"));
      return true;
    }
  } catch {
    // Browser may restrict API in some contexts; ignore safely.
  }
  return false;
}

export async function triggerNativeInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  if (typeof window === "undefined") return "unavailable";

  const promptEvent = window.__settlevoDeferredInstallPrompt;
  if (!promptEvent) {
    return "unavailable";
  }

  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === "accepted") {
      window.__settlevoDeferredInstallPrompt = null;
      markPwaInstalled();
      window.dispatchEvent(new CustomEvent("settlevo:pwa-installed"));
      return "accepted";
    }
    return "dismissed";
  } catch (err) {
    console.warn("[Settlevo PWA] Install error:", err);
    return "unavailable";
  }
}
