import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { t } from "@/messages/en";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Titel, Beschreibung und Einstellungen für "Zum Home-Bildschirm" auf dem iPhone.
export const metadata: Metadata = {
  title: t.app.name,
  description: t.app.tagline,
  applicationName: t.app.name,
  appleWebApp: { capable: true, title: t.app.name, statusBarStyle: "default" },
  // Solange die App in Arbeit ist: Suchmaschinen wie Google sollen sie nicht anzeigen.
  // Vor dem offiziellen Start wieder entfernen.
  robots: { index: false, follow: false },
};

// Sorgt dafür, dass die Seite auf dem Handy richtig skaliert und bis an den Rand geht.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
};

// Das "Grundgerüst", das um jede Seite der App herum liegt.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-zinc-50 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
        {children}
      </body>
    </html>
  );
}
