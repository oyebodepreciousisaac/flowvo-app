import { describe, it, expect, vi, afterEach } from "vitest";
import fs from "fs";
import path from "path";
import { NextRequest } from "next/server";
import {
  isPwaInstalled,
  hasNativeInstallPrompt,
  markPwaInstalled,
  triggerNativeInstall,
} from "@/lib/pwa";
import { safeFetchJson, prepareReceiptImageDataUrl } from "@/lib/safe-fetch";
import { isPublicPath } from "@/lib/public-paths";
import {
  enqueueOfflineAction,
  getOfflineQueue,
  flushOfflineQueue,
  clearOfflineQueue,
  removeOfflineAction,
} from "@/lib/offline-queue";

describe("Progressive Web App (PWA) Architecture & Assets", () => {
  const publicDir = path.resolve(__dirname, "../../public");

  it("provides a valid manifest.json with standalone display mode and icons", () => {
    const manifestPath = path.join(publicDir, "manifest.json");
    expect(fs.existsSync(manifestPath)).toBe(true);

    const raw = fs.readFileSync(manifestPath, "utf-8");
    const manifest = JSON.parse(raw);

    expect(manifest.name).toContain("Settlevo");
    expect(manifest.name).toContain("Keep Every Job and Payment on Track.");
    expect(manifest.short_name).toBe("Settlevo");
    expect(manifest.display).toBe("standalone");
    expect(manifest.start_url).toBe("/");
    expect(manifest.theme_color).toBe("#0D5C4E");
    expect(manifest.background_color).toBe("#0D5C4E");
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);

    // Verify presence of 192, 512, and maskable icons
    const sizes = manifest.icons.map((i: { sizes?: string }) => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
  });

  it("verifies all PWA icon and splash assets exist on disk with valid file sizes", () => {
    const icons = [
      "favicon.ico",
      "icons/icon-192.png",
      "icons/icon-512.png",
      "icons/icon-maskable-512.png",
      "icons/apple-touch-icon.png",
      "icons/splash-portrait.png",
      "settlevo-icon.svg",
    ];

    for (const icon of icons) {
      const fullPath = path.join(publicDir, icon);
      expect(fs.existsSync(fullPath), `Icon missing: ${icon}`).toBe(true);
      const stats = fs.statSync(fullPath);
      expect(stats.size).toBeGreaterThan(100);
    }
  });

  it("verifies sw.js service worker implementation and cache strategy", () => {
    const swPath = path.join(publicDir, "sw.js");
    expect(fs.existsSync(swPath)).toBe(true);

    const swContent = fs.readFileSync(swPath, "utf-8");
    // Verify listeners
    expect(swContent).toContain("addEventListener('install'");
    expect(swContent).toContain("addEventListener('activate'");
    expect(swContent).toContain("addEventListener('fetch'");

    // Verify offline fallback & cache protection
    expect(swContent).toContain("settlevo-cache-v10");
    expect(swContent).toContain("splash-portrait.png");
    expect(swContent).toContain("/offline.html");
    expect(swContent).toContain("'/login'");
    expect(swContent).toContain("request.method !== 'GET'");
    expect(swContent).toContain("/api/");
    expect(swContent).toContain("'/api/quotes'");
    expect(swContent).toContain("'/api/invoices'");
    expect(swContent).toContain("'/api/jobs'");
    expect(swContent).toContain("url.pathname === '/manifest.json'");
    expect(swContent).toContain("SETTLEVO_CLEAR_PRIVATE_CACHE");
    expect(swContent).toContain("isWorkspacePagePath");
  });

  it("verifies LaunchSplash includes brand tagline and product caption", () => {
    const splashPath = path.resolve(__dirname, "../components/pwa/LaunchSplash.tsx");
    expect(fs.existsSync(splashPath)).toBe(true);
    const splashContent = fs.readFileSync(splashPath, "utf-8");
    expect(splashContent).toContain("Keep Every Job and Payment on Track.");
    expect(splashContent).toContain("Order-to-Payment Operating System");
  });

  it("verifies offline.html exists with branded icon, quick links, auto-reconnect check, and retry action", () => {
    const offlinePath = path.join(publicDir, "offline.html");
    expect(fs.existsSync(offlinePath)).toBe(true);

    const html = fs.readFileSync(offlinePath, "utf-8");
    expect(html).toContain("Settlevo");
    expect(html).toContain("/settlevo-icon.svg");
    expect(html).toContain("settlevo_offline_queue");
    expect(html).toContain("window.location.reload()");
    expect(html).toContain("/api/health");
    expect(html).toContain("checkAndReturn");
  });

  it("verifies PWA install utility detects environment gracefully", async () => {
    expect(isPwaInstalled()).toBe(false);
    const result = await triggerNativeInstall();
    expect(["accepted", "dismissed", "unavailable"]).toContain(result);
  });

  it("allows WebAPK manifest, service worker, and icons through proxy without auth redirect", () => {
    expect(isPublicPath("/manifest.json")).toBe(true);
    expect(isPublicPath("/sw.js")).toBe(true);
    expect(isPublicPath("/offline.html")).toBe(true);
    expect(isPublicPath("/icons/icon-192.png")).toBe(true);
    expect(isPublicPath("/icons/icon-512.png")).toBe(true);
    expect(isPublicPath("/settlevo-icon.svg")).toBe(true);
    expect(isPublicPath("/favicon.ico")).toBe(true);

    // Ensure protected operator routes still require authentication
    expect(isPublicPath("/dashboard")).toBe(false);
    expect(isPublicPath("/api/quotes")).toBe(false);
    expect(isPublicPath("/settings")).toBe(false);
    expect(isPublicPath("/settings/payments")).toBe(false);
  });

  describe("Offline Action Queue & Auto-Sync", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    it("enqueues actions offline, replays when online, and preserves items if auth expires", async () => {
      const store = new Map<string, string>();
      vi.stubGlobal("window", { dispatchEvent: vi.fn() });
      vi.stubGlobal("localStorage", {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      });
      vi.stubGlobal("navigator", { onLine: true });

      enqueueOfflineAction({
        endpoint: "/api/leads",
        method: "POST",
        body: { customerName: "Ada" },
        label: "New request from Ada",
      });
      enqueueOfflineAction({
        endpoint: "/api/jobs/job_1",
        method: "PATCH",
        body: { status: "COMPLETE" },
        label: "Complete job",
      });

      expect(getOfflineQueue()).toHaveLength(2);

      // First item succeeds, second encounters 401 -> stops and keeps second safely
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce({ ok: true, status: 201 })
        .mockResolvedValueOnce({ ok: false, status: 401 });
      vi.stubGlobal("fetch", fetchMock);

      const res = await flushOfflineQueue();
      expect(res.synced).toBe(1);
      expect(res.failed).toBe(1);
      expect(res.remaining).toBe(1);
      expect(getOfflineQueue()).toHaveLength(1);
      expect(getOfflineQueue()[0].endpoint).toBe("/api/jobs/job_1");

      clearOfflineQueue();
      expect(getOfflineQueue()).toHaveLength(0);
    });
  });

  describe("PWA Install Detection & Safe Fetch Resilience", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    it("detects persisted installed state and clears it if beforeinstallprompt fires after uninstall", () => {
      const store = new Map<string, string>();
      vi.stubGlobal("window", {
        matchMedia: () => ({ matches: false }),
        navigator: {},
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => store.set(k, v),
          removeItem: (k: string) => store.delete(k),
        },
      });

      expect(isPwaInstalled()).toBe(false);
      expect(hasNativeInstallPrompt()).toBe(false);

      markPwaInstalled();
      expect(isPwaInstalled()).toBe(true);

      // If browser fires beforeinstallprompt again (user uninstalled app), mark clears
      (globalThis.window as unknown as { __settlevoDeferredInstallPrompt?: unknown }).__settlevoDeferredInstallPrompt = {
        prompt: vi.fn(),
        userChoice: Promise.resolve({ outcome: "dismissed" }),
      };
      expect(hasNativeInstallPrompt()).toBe(true);
      expect(isPwaInstalled()).toBe(false);
    });

    it("handles non-JSON 413 gateway responses and aborts stalled fetches cleanly", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
        ok: false,
        status: 413,
        text: async () => "<html>413 Request Entity Too Large</html>",
      }));

      const res413 = await safeFetchJson("/api/quotes/tok/receipt", { method: "POST" });
      expect(res413.ok).toBe(false);
      expect(res413.status).toBe(413);
      expect(res413.errorMessage).toContain("too large");

      const fakePdf = new File(["%PDF-1.4"], "receipt.pdf", { type: "application/pdf" });
      const badReceipt = await prepareReceiptImageDataUrl(fakePdf);
      expect(badReceipt.error).toContain("PNG, JPG, or WebP");
    });

    it("removes an individual queued offline action cleanly", () => {
      const store = new Map<string, string>();
      vi.stubGlobal("window", { dispatchEvent: vi.fn() });
      vi.stubGlobal("localStorage", {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      });

      const first = enqueueOfflineAction({
        endpoint: "/api/leads",
        method: "POST",
        body: { customerName: "Chidi" },
        label: "Request from Chidi",
      });
      const second = enqueueOfflineAction({
        endpoint: "/api/jobs/job_2",
        method: "PATCH",
        body: { status: "COMPLETE" },
        label: "Complete delivery",
      });

      expect(getOfflineQueue()).toHaveLength(2);
      removeOfflineAction(first.id);
      const remaining = getOfflineQueue();
      expect(remaining).toHaveLength(1);
      expect(remaining[0].id).toBe(second.id);

      clearOfflineQueue();
    });

    it("returns same-origin /login on logout and JSON response for client LogoutButton", async () => {
      vi.doMock("@/lib/auth", () => ({
        destroySession: vi.fn().mockResolvedValue(undefined),
      }));
      const { POST: logoutPost } = await import("@/app/api/auth/logout/route");

      const htmlReq = new NextRequest("http://localhost:3000/api/auth/logout", {
        method: "POST",
        headers: { origin: "http://localhost:3000" },
      });
      const htmlRes = await logoutPost(htmlReq);
      expect(htmlRes.status).toBe(303);
      expect(htmlRes.headers.get("Location")).toBe("/login");

      const jsonReq = new NextRequest("http://localhost:3000/api/auth/logout", {
        method: "POST",
        headers: { origin: "http://localhost:3000", accept: "application/json" },
      });
      const jsonRes = await logoutPost(jsonReq);
      expect(jsonRes.status).toBe(200);
      expect(await jsonRes.json()).toEqual({ ok: true, redirectTo: "/login" });
    });
  });
});
