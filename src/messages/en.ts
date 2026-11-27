// Alle Texte, die man in der App sieht, stehen hier an einem Ort.
// Vorteil: Für eine deutsche Version legen wir später einfach eine
// Datei "de.ts" mit denselben Schlüsseln an, statt überall im Code zu suchen.

export const en = {
  app: {
    name: "Startly",
    tagline: "Plan your day. Get reminded until it's done.",
  },
  home: {
    comingSoon: "Hello world! The app is under construction.",
  },
  systemCheck: {
    title: "System check",
    database: "Database",
    notConfigured: "Not set up yet",
    checking: "Checking…",
    connected: "Connected",
    unreachable: "Not reachable",
  },
} as const;

// Aktuell gibt es nur Englisch. Überall in der App benutzen wir "t" (für "text").
export const t = en;
