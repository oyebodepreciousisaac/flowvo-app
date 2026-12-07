import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { PWARegister } from "@/components/pwa/PWARegister";
import "./globals.css";

export const metadata: Metadata = {
  title: "Settlevo — Lead to Cash Automation",
  description: "Automate your lead capture, quoting, job management, invoicing, and review requests.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Settlevo",
  },
  icons: {
    icon: [
      { url: "/favicon.ico?v=7", sizes: "48x48 32x32 16x16", type: "image/x-icon" },
      { url: "/icons/icon-192.png?v=7", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png?v=7", sizes: "512x512", type: "image/png" },
      { url: "/settlevo-icon.svg?v=7", type: "image/svg+xml" },
    ],
    shortcut: ["/favicon.ico?v=7"],
    apple: [
      { url: "/icons/apple-touch-icon.png?v=7", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#0D5C4E",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

/**
 * Inline script that runs BEFORE React hydrates to prevent a flash of the
 * wrong theme (FOUT) and immediately captures the PWA install prompt.
 */
const themeScript = `
(function() {
  try {
    var stored = localStorage.getItem('settlevo-theme') || localStorage.getItem('flowvo-theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var theme = stored === 'dark' || stored === 'light' ? stored : (prefersDark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', theme);
  } catch (e) {}

  // Capture PWA install event from millisecond zero so it is never missed
  if (!window.__settlevoInstallListenersBound) {
    window.__settlevoInstallListenersBound = true;
    window.addEventListener('beforeinstallprompt', function(e) {
      e.preventDefault();
      window.__settlevoDeferredInstallPrompt = e;
      window.dispatchEvent(new CustomEvent('settlevo:pwa-installable'));
    });
    window.addEventListener('appinstalled', function() {
      window.__settlevoDeferredInstallPrompt = null;
      try { localStorage.setItem('settlevo-pwa-installed', '1'); } catch (e) {}
      window.dispatchEvent(new CustomEvent('settlevo:pwa-installed'));
    });
  }
})();
`.trim();

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <link rel="manifest" href="/manifest.json" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-touch-fullscreen" content="yes" />
        <meta name="theme-color" content="#0D5C4E" />
      </head>
      <body>
        {/* Theme & install prompt bootstrapper (runs before hydration so beforeinstallprompt is never missed) */}
        <Script
          id="settlevo-theme-anti-flash"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: themeScript }}
        />
        <PWARegister />
        {children}
      </body>
    </html>
  );
}
