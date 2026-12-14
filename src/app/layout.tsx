import type { Metadata, Viewport } from "next";
import "./globals.css";
import { BottomNav } from "@/components/BottomNav";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";

export const metadata: Metadata = {
  title: { default: "Leggo · Learn Italian by reading", template: "%s · Leggo" },
  description:
    "Read Italian graded readers with instant English and Arabic help, save words in context and review them with spaced repetition.",
  applicationName: "Leggo",
  manifest: "/manifest.json",
  appleWebApp: { capable: true, title: "Leggo", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#faf6ef",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr">
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-4 focus:py-3 focus:text-white"
        >
          Skip to content
        </a>
        <div
          className="mx-auto flex min-h-dvh max-w-xl flex-col"
          style={{ paddingTop: "var(--safe-top)" }}
        >
          <main
            id="main"
            className="flex-1"
            style={{ paddingBottom: "calc(var(--nav-height) + var(--safe-bottom) + 16px)" }}
          >
            {children}
          </main>
        </div>
        <BottomNav />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
