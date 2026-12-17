import type { Metadata, Viewport } from "next";
import { Inter, Instrument_Serif } from "next/font/google";
import { InkPress } from "@/components/InkPress";
import { InstallPromptListener } from "@/components/InstallPromptListener";
import { MotionProvider } from "@/components/motion";
import { themeScript } from "@/lib/themeScript";
import { t } from "@/messages/en";
import "./globals.css";

// Zwei Schriften: Inter für kleine Beschriftungen, Instrument Serif für Überschriften und Aufgaben.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const instrument = Instrument_Serif({
  variable: "--font-instrument",
  weight: "400",
  style: ["normal", "italic"],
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
};

// Das "Grundgerüst", das um jede Seite der App herum liegt.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: Das Skript setzt data-theme, bevor React startet.
    <html lang="en" className={`${inter.variable} ${instrument.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-full flex-col bg-canvas font-sans text-ink">
        <InstallPromptListener />
        <InkPress />
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
