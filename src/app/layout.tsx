import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

// Polices système (pas de dépendance réseau à la compilation, contrairement à
// next/font/google — plus robuste en environnement de build sans accès
// internet à fonts.googleapis.com, et évite tout appel à un service tiers).
const fontVariablesStyle = {
  ["--font-geist-sans" as string]:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  ["--font-geist-mono" as string]:
    "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace",
} as React.CSSProperties;

export const metadata: Metadata = {
  title: "Cartothèque Kankyo — Cartes pour rapports d'étude",
  description:
    "Outil cartographique pour la création de cartes thématiques pour rapports d'études environnementales (EIES, EIESA, audits, hydraulique).",
  keywords: [
    "cartothèque",
    "cartographie",
    "EIES",
    "EIESA",
    "étude environnementale",
    "OpenStreetMap",
    "Leaflet",
    "SIG",
    "PWA",
  ],
  authors: [{ name: "Kankyo Consulting" }],
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Cartothèque",
  },
  icons: {
    icon: [
      { url: "/icon-192.svg", type: "image/svg+xml" },
      { url: "/icon-512.svg", type: "image/svg+xml" },
    ],
    apple: "/icon-192.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#047857",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        {/* Register service worker for PWA / offline support */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js').then(
                    function(registration) {
                      console.log('[PWA] Service Worker enregistré:', registration.scope);
                    },
                    function(err) {
                      console.warn('[PWA] Échec enregistrement Service Worker:', err);
                    }
                  );
                });
              }
            `,
          }}
        />
      </head>
      <body
        style={fontVariablesStyle}
        className="antialiased bg-background text-foreground"
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
