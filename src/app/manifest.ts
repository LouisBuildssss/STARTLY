import type { MetadataRoute } from "next";
import { t } from "@/messages/en";

// Das "Manifest" beschreibt die App für das Handy: Name, Symbol, Farben
// und dass sie ohne Browser-Leiste wie eine echte App starten soll.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: t.app.name,
    short_name: t.app.name,
    description: t.app.tagline,
    start_url: "/today",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#000000",
    icons: [
      // Lorbeerkranz mit "Laurive". Neue Dateinamen, damit Handys das neue Symbol holen.
      { src: "/icons/laurive-black-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/laurive-black-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/laurive-black-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
