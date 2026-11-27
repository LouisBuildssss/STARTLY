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

// Titel und Beschreibung, die z. B. im Browser-Tab erscheinen.
export const metadata: Metadata = {
  title: t.app.name,
  description: t.app.tagline,
  // Solange die App in Arbeit ist: Suchmaschinen wie Google sollen sie nicht anzeigen.
  // Vor dem offiziellen Start wieder entfernen.
  robots: { index: false, follow: false },
};

// Sorgt dafür, dass die Seite auf dem Handy richtig skaliert.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

// Das "Grundgerüst", das um jede Seite der App herum liegt.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
