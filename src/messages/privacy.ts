// Datenschutzerklärung – die gültige Fassung (Englisch + Deutsch).
// Steht in einer eigenen Datei, weil sie lang ist. Wer verantwortlich ist
// (Name, Kontakt), kommt nicht von hier, sondern aus src/lib/operator.ts.
// Wenn sich ändert, welche Daten die App speichert (z. B. KI wird eingeschaltet),
// MUSS dieser Text mit angepasst werden – auf beiden Sprachen.

export type PrivacyPart = { title?: string; text?: string[]; list?: string[] };
export type PrivacySection = { heading: string; parts: PrivacyPart[] };

export type PrivacyText = {
  title: string;
  /** Überschrift auf der Seite; darf eine weiche Trennstelle (­) enthalten. */
  heading: string;
  lastUpdated: string;
  otherLanguage: string;
  controllerHeading: string;
  controllerIntro: string;
  controllerMissing: string;
  email: string;
  sections: PrivacySection[];
};

export const privacy: Record<"en" | "de", PrivacyText> = {
  en: {
    title: "Privacy policy",
    heading: "Privacy policy",
    lastUpdated: "Last updated: 21 December 2026",
    otherLanguage: "Deutsche Version",
    controllerHeading: "1. Who is responsible?",
    controllerIntro: "The controller responsible for processing your data in this app is:",
    controllerMissing: "The contact details will be added before Laurive is released to the public.",
    email: "Email",
    sections: [
      {
        heading: "2. The most important points",
        parts: [
          {
            list: [
              "Laurive only stores what the app needs to work: your account, your goals, your tasks, your board and your settings.",
              "You don't need an email address to sign up.",
              "There are no ads, no tracking and no analytics tools. Your data is not sold.",
              "You can export your data and delete your account with all its data at any time in Settings.",
            ],
          },
        ],
      },
      {
        heading: "3. What data we process and why",
        parts: [
          {
            title: "3.1 Your account",
            list: [
              "Data: username, password, recovery codes, time zone, the times you choose for planning and review, your reminder settings, the time at which you confirmed your age when signing up, and – only if you enter it – the name Laurive greets you with.",
              "Your password and recovery codes are stored only as a hash – converted in a way that nobody, including us, can read them back. We can only check whether an entry is correct.",
              "Purpose: so that you can log in and your data belongs only to you.",
              "Legal basis: Art. 6(1)(b) GDPR (providing the app you want to use).",
            ],
          },
          {
            title: "3.2 Your goals, tasks and reviews",
            list: [
              "Data: titles, days and times of your tasks, things you want to do every day (title, time and on which days you did or skipped them), an optional timer or counter for a task and how long you focused or how far you counted, your weekly, monthly and yearly goals, whether something is done, your streak and statistics, and a record of which daily and weekly notifications were sent to you (so that you don't get them twice).",
              "Purpose: this is the core of the app.",
              "Legal basis: Art. 6(1)(b) GDPR.",
            ],
          },
          {
            title: "3.3 Questionnaire (optional)",
            list: [
              "Data: your answers to the questionnaire for goal suggestions.",
              "Purpose: so that the app can suggest goals that fit you. You can skip the questionnaire.",
              "Legal basis: Art. 6(1)(b) GDPR.",
            ],
          },
          {
            title: "3.4 Notifications (push)",
            list: [
              "Data: a technical address of your device for notifications (“push subscription”) with the related keys, and your browser and operating system (the so-called user agent).",
              "Purpose: so that we can remind you of your tasks.",
              "You only get notifications if you explicitly allow them. You can turn them off at any time in the settings of your phone or browser.",
              "Legal basis: your consent, Art. 6(1)(a) GDPR and § 25(1) TDDDG.",
            ],
          },
          {
            title: "3.5 Storage on your device",
            text: [
              "The app stores on your device that you are logged in, a copy of your settings so that it opens quickly, whether you chose light or dark and, while a timer or counter is open, its current state. It also installs a “service worker” (a small helper program of the browser that shows notifications). This is strictly necessary for the app to work (§ 25(2) No. 2 TDDDG). No cookies are used for advertising or tracking.",
              "What you write down under “Clear your head” is stored only on your device, too. We don't receive it. Only if you turn a thought into a task or a goal is its text stored in your account like any other task or goal (see 3.2). Thoughts you let go, tick off or turn into a task or goal are only hidden. The thoughts are deleted when you delete them, delete your account in the app on this device, or remove the app or its website data.",
            ],
          },
          {
            title: "3.6 Protection against misuse",
            list: [
              "To stop automated attacks, we count how often sign-up and password reset are tried from the same internet connection. For this we briefly store a fingerprint (hash) of your IP address – not the IP address itself. It is deleted automatically after one day at the latest.",
              "Legal basis: Art. 6(1)(f) GDPR (our legitimate interest in a secure service).",
            ],
          },
          {
            title: "3.7 Technical data when you use the app",
            list: [
              "Data: IP address, time, page requested, browser and operating system. This data is created automatically with every request and ends up in the logs of our service providers.",
              "Purpose: so that the app runs securely and without errors, and attacks can be detected.",
              "Legal basis: Art. 6(1)(f) GDPR (our legitimate interest in secure operation).",
            ],
          },
          {
            title: "3.8 Voice input (optional)",
            list: [
              "If you tap the microphone, the built-in speech recognition of your browser or phone turns your words into text. Depending on your device, this happens on the device itself or at the maker of your browser – Apple for Safari, Google for Chrome – under their privacy terms. This may involve a transfer to the USA.",
              "Laurive never receives or stores an audio recording. We only get the finished text, which you can check before saving. It is stored like any other task (see 3.2).",
              "The microphone is only used when you tap it yourself and allow it in your browser. You can withdraw this permission at any time in the settings of your phone or browser. The app works just the same without the microphone.",
              "Legal basis: your consent, Art. 6(1)(a) GDPR.",
            ],
          },
          {
            title: "3.9 Feedback (optional)",
            list: [
              "Laurive asks you once whether you like the app. You can also send feedback at any time in Settings. Both are voluntary – you can simply tap “No thanks”.",
              "Data: your star rating (1 to 5) and the text you write, plus the time. We store this without your username or account ID, so we cannot link it to you. Please do not write any personal details into the text.",
              "Purpose: to improve the app. Legal basis: your consent, Art. 6(1)(a) GDPR. The app only remembers that you were asked (in your account), so that it does not ask again.",
            ],
          },
          {
            title: "3.10 Board (optional)",
            list: [
              "Data: what you write and draw on the board. It is stored in your account and only you can see it in the app.",
              "The PDF is created directly on your device. We don't receive it. If you share it, that happens through the app you choose.",
              "Purpose: so that you can write down your ideas and find them again. Legal basis: Art. 6(1)(b) GDPR.",
            ],
          },
        ],
      },
      {
        heading: "4. Service providers",
        parts: [
          {
            text: [
              "We work with the following service providers. They process data only on our behalf and according to our instructions (Art. 28 GDPR).",
            ],
            list: [
              "Supabase Inc., USA – database and login. Your data is stored on servers in Frankfurt (EU).",
              "Vercel Inc., USA – runs the app on the internet (hosting).",
              "The push service of your device (for example Apple, Google, Mozilla or Microsoft, depending on your phone and browser) – delivers notifications. The content of a notification is transmitted encrypted; the push service only sees the technical device address and the time.",
            ],
          },
          {
            text: [
              "Some of these providers are based in the USA or may access data from there. Such transfers are protected by the EU-U.S. Data Privacy Framework or by EU Standard Contractual Clauses.",
              "Fonts are loaded from our own server. There is no connection to Google for this.",
            ],
          },
        ],
      },
      {
        heading: "5. How long we keep data",
        parts: [
          {
            list: [
              "Account and content: until you delete your account. When you delete it, all your data is removed from the database immediately. Backups at our service provider are overwritten automatically after a short time.",
              "Push subscriptions: until you turn off notifications, delete your account, or the device address becomes invalid.",
              "Fingerprints for protection against misuse: one day at most.",
              "Feedback: until we have evaluated it, at the latest after 12 months.",
              "Technical logs: only briefly, as provided by the respective service provider.",
            ],
          },
        ],
      },
      {
        heading: "6. Children and teenagers",
        parts: [
          {
            text: [
              "Laurive is meant for teenagers and young adults aged 13 and over.",
              "When you sign up, you confirm that you are at least 13 years old. If you are under 16, you also confirm that a parent or another legal guardian agrees to you using Laurive. This is necessary because in Germany you can only consent to data processing yourself from the age of 16 (Art. 8 GDPR), for example when you turn on notifications. We store the time of this confirmation with your account.",
            ],
          },
        ],
      },
      {
        heading: "7. Your rights",
        parts: [
          {
            text: ["You have the right to:"],
            list: [
              "access the data we store about you (Art. 15 GDPR),",
              "have incorrect data corrected (Art. 16 GDPR),",
              "have your data deleted (Art. 17 GDPR) – directly in the app under Settings,",
              "restrict processing (Art. 18 GDPR),",
              "data portability (Art. 20 GDPR) – export directly in the app under Settings,",
              "object to processing based on legitimate interests (Art. 21 GDPR),",
              "withdraw your consent at any time with effect for the future (Art. 7(3) GDPR), for example by turning off notifications.",
            ],
          },
          {
            text: [
              "To use your rights, write to the email address in section 1.",
              "You also have the right to lodge a complaint with a data protection supervisory authority (Art. 77 GDPR), for example in the EU country where you live.",
            ],
          },
        ],
      },
      {
        heading: "8. Do you have to provide data?",
        parts: [
          {
            text: [
              "For an account we need a username and a password. Without them you can't use the app. Everything else (your name, goals, questionnaire, notifications) is optional. There is no automated decision-making within the meaning of Art. 22 GDPR.",
            ],
          },
        ],
      },
      {
        heading: "9. Security",
        parts: [
          {
            list: [
              "All connections are encrypted (HTTPS).",
              "Passwords and recovery codes are stored only as hashes.",
              "The database only lets each account see its own data (row level security).",
            ],
          },
        ],
      },
      {
        heading: "10. Changes",
        parts: [
          {
            text: ["If the app changes, we update this privacy policy. The current version in the app always applies."],
          },
        ],
      },
    ],
  },

  de: {
    title: "Datenschutzerklärung",
    heading: "Datenschutz­erklärung",
    lastUpdated: "Stand: 21. Dezember 2026",
    otherLanguage: "English version",
    controllerHeading: "1. Wer ist verantwortlich?",
    controllerIntro: "Verantwortlich für die Verarbeitung deiner Daten in dieser App ist:",
    controllerMissing: "Die Kontaktdaten werden ergänzt, bevor Laurive öffentlich startet.",
    email: "E-Mail",
    sections: [
      {
        heading: "2. Das Wichtigste in Kürze",
        parts: [
          {
            list: [
              "Laurive speichert nur, was die App zum Funktionieren braucht: dein Konto, deine Ziele, deine Aufgaben, dein Board und deine Einstellungen.",
              "Für die Anmeldung brauchst du keine E-Mail-Adresse.",
              "Es gibt keine Werbung, kein Tracking und keine Analyse-Tools. Deine Daten werden nicht verkauft.",
              "Du kannst deine Daten jederzeit in den Einstellungen exportieren und dein Konto mit allen Daten löschen.",
            ],
          },
        ],
      },
      {
        heading: "3. Welche Daten wir verarbeiten und warum",
        parts: [
          {
            title: "3.1 Dein Konto",
            list: [
              "Daten: Benutzername, Passwort, Wiederherstellungscodes, Zeitzone, deine gewählten Uhrzeiten für Planung und Rückblick, deine Einstellungen für Erinnerungen, der Zeitpunkt, zu dem du bei der Registrierung dein Alter bestätigt hast, und – nur wenn du ihn einträgst – der Name, mit dem Laurive dich begrüßt.",
              "Passwort und Wiederherstellungscodes werden nur als Hash gespeichert – also so umgewandelt, dass niemand, auch wir nicht, sie wieder auslesen kann. Man kann nur prüfen, ob eine Eingabe stimmt.",
              "Zweck: Damit du dich anmelden kannst und deine Daten nur dir gehören.",
              "Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO (Bereitstellung der App, die du nutzen möchtest).",
            ],
          },
          {
            title: "3.2 Deine Ziele, Aufgaben und Rückblicke",
            list: [
              "Daten: Titel, Tage und Uhrzeiten deiner Aufgaben, Dinge, die du jeden Tag tun möchtest (Titel, Uhrzeit und an welchen Tagen du sie geschafft oder übersprungen hast), ein freiwilliger Timer oder Zähler zu einer Aufgabe und wie lange du fokussiert warst oder wie weit du gezählt hast, deine Wochen-, Monats- und Jahresziele, ob etwas erledigt ist, deine Serie (Streak) und Statistik sowie ein Protokoll, welche Tages- und Wochenmitteilungen du bekommen hast (damit du sie nicht doppelt bekommst).",
              "Zweck: Das ist der Kern der App.",
              "Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO.",
            ],
          },
          {
            title: "3.3 Fragebogen (freiwillig)",
            list: [
              "Daten: Deine Antworten auf den Fragebogen für Zielvorschläge.",
              "Zweck: Damit die App dir passende Ziele vorschlagen kann. Du kannst den Fragebogen überspringen.",
              "Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO.",
            ],
          },
          {
            title: "3.4 Mitteilungen (Push)",
            list: [
              "Daten: Eine technische Adresse deines Geräts für Mitteilungen („Push-Abo“) mit den zugehörigen Schlüsseln sowie dein Browser und Betriebssystem (der sogenannte User-Agent).",
              "Zweck: Damit wir dich an deine Aufgaben erinnern können.",
              "Mitteilungen bekommst du nur, wenn du sie ausdrücklich erlaubst. Du kannst sie jederzeit in den Einstellungen deines Handys oder Browsers wieder ausschalten.",
              "Rechtsgrundlage: Deine Einwilligung, Art. 6 Abs. 1 lit. a DSGVO und § 25 Abs. 1 TDDDG.",
            ],
          },
          {
            title: "3.5 Speicherung auf deinem Gerät",
            text: [
              "Die App speichert auf deinem Gerät, dass du angemeldet bist, eine Kopie deiner Einstellungen, damit sie schnell startet, ob du hell oder dunkel gewählt hast, und – solange ein Timer oder Zähler offen ist – dessen aktuellen Stand. Außerdem installiert sie einen „Service Worker“ (ein kleines Hilfsprogramm des Browsers, das Mitteilungen anzeigt). Das ist für die App unbedingt nötig (§ 25 Abs. 2 Nr. 2 TDDDG). Es werden keine Cookies für Werbung oder Tracking verwendet.",
              "Auch was du unter „Clear your head“ aufschreibst, wird nur auf deinem Gerät gespeichert. Wir bekommen es nicht. Erst wenn du einen Gedanken zu einer Aufgabe oder einem Ziel machst, wird sein Text wie jede andere Aufgabe bzw. jedes andere Ziel in deinem Konto gespeichert (siehe 3.2). Gedanken, die du loslässt, abhakst oder zu einer Aufgabe oder einem Ziel machst, werden nur ausgeblendet. Gelöscht werden die Gedanken, wenn du sie löschst, dein Konto in der App auf diesem Gerät löschst oder die App bzw. ihre Website-Daten entfernst.",
            ],
          },
          {
            title: "3.6 Schutz vor Missbrauch",
            list: [
              "Um automatische Angriffe zu verhindern, zählen wir, wie oft Registrierung und Passwort-Zurücksetzen von derselben Internetverbindung aus versucht werden. Dafür speichern wir kurz einen Fingerabdruck (Hash) deiner IP-Adresse – nicht die IP-Adresse selbst. Er wird spätestens nach einem Tag automatisch gelöscht.",
              "Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO (unser berechtigtes Interesse an einem sicheren Dienst).",
            ],
          },
          {
            title: "3.7 Technische Daten bei der Nutzung",
            list: [
              "Daten: IP-Adresse, Zeitpunkt, aufgerufene Seite, Browser und Betriebssystem. Diese Daten entstehen automatisch bei jedem Aufruf und landen in Protokollen unserer Dienstleister.",
              "Zweck: Damit die App sicher und fehlerfrei läuft und Angriffe erkannt werden können.",
              "Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an einem sicheren Betrieb).",
            ],
          },
          {
            title: "3.8 Spracheingabe (freiwillig)",
            list: [
              "Wenn du auf das Mikrofon tippst, wandelt die eingebaute Spracherkennung deines Browsers bzw. Handys deine Worte in Text um. Je nach Gerät passiert das direkt auf dem Gerät oder beim Hersteller des Browsers – bei Safari bei Apple, bei Chrome bei Google – nach dessen Datenschutzbestimmungen. Dabei kann eine Übermittlung in die USA stattfinden.",
              "Laurive bekommt keine Tonaufnahme und speichert keine. Wir erhalten nur den fertigen Text, den du vor dem Speichern prüfen kannst. Gespeichert wird er wie jede andere Aufgabe (siehe 3.2).",
              "Das Mikrofon wird nur benutzt, wenn du es selbst antippst und es in deinem Browser erlaubst. Du kannst die Erlaubnis jederzeit in den Einstellungen deines Handys oder Browsers entziehen. Ohne Mikrofon funktioniert die App genauso.",
              "Rechtsgrundlage: deine Einwilligung, Art. 6 Abs. 1 lit. a DSGVO.",
            ],
          },
          {
            title: "3.9 Feedback (freiwillig)",
            list: [
              "Laurive fragt dich einmal, wie dir die App gefällt. Außerdem kannst du in den Einstellungen jederzeit Feedback schicken. Beides ist freiwillig – du kannst einfach auf „No thanks“ tippen.",
              "Daten: deine Sterne-Bewertung (1 bis 5) und der Text, den du schreibst, dazu der Zeitpunkt. Wir speichern das ohne deinen Benutzernamen und ohne Konto-ID, können es dir also nicht zuordnen. Bitte schreib keine persönlichen Angaben in den Text.",
              "Zweck: die App verbessern. Rechtsgrundlage: deine Einwilligung, Art. 6 Abs. 1 lit. a DSGVO. Die App merkt sich nur (in deinem Konto), dass sie dich gefragt hat, damit sie nicht noch einmal fragt.",
            ],
          },
          {
            title: "3.10 Board (freiwillig)",
            list: [
              "Daten: Was du auf dem Board schreibst und malst. Es wird in deinem Konto gespeichert, und in der App siehst nur du es.",
              "Die PDF entsteht direkt auf deinem Gerät, wir bekommen sie nicht. Wenn du sie teilst, läuft das über die App, die du dafür auswählst.",
              "Zweck: Damit du deine Ideen aufschreiben und wiederfinden kannst. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO.",
            ],
          },
        ],
      },
      {
        heading: "4. Dienstleister",
        parts: [
          {
            text: [
              "Wir arbeiten mit folgenden Dienstleistern zusammen. Sie verarbeiten Daten nur in unserem Auftrag und nach unseren Weisungen (Art. 28 DSGVO).",
            ],
            list: [
              "Supabase Inc., USA – Datenbank und Anmeldung. Deine Daten liegen auf Servern in Frankfurt (EU).",
              "Vercel Inc., USA – stellt die App ins Internet (Hosting).",
              "Der Push-Dienst deines Geräts (z. B. Apple, Google, Mozilla oder Microsoft, je nach Handy und Browser) – liefert Mitteilungen aus. Der Inhalt einer Mitteilung wird verschlüsselt übertragen; der Push-Dienst sieht nur die technische Geräteadresse und den Zeitpunkt.",
            ],
          },
          {
            text: [
              "Einige dieser Dienstleister sitzen in den USA oder können von dort auf Daten zugreifen. Solche Übermittlungen sind durch das EU-US Data Privacy Framework oder durch EU-Standardvertragsklauseln abgesichert.",
              "Schriftarten werden von unserem eigenen Server geladen. Dafür besteht keine Verbindung zu Google.",
            ],
          },
        ],
      },
      {
        heading: "5. Wie lange wir Daten speichern",
        parts: [
          {
            list: [
              "Konto und Inhalte: Bis du dein Konto löschst. Beim Löschen werden alle deine Daten sofort aus der Datenbank entfernt. Sicherungskopien beim Dienstleister werden nach kurzer Zeit automatisch überschrieben.",
              "Push-Abos: Bis du Mitteilungen ausschaltest, dein Konto löschst oder die Geräteadresse ungültig wird.",
              "Fingerabdrücke zum Schutz vor Missbrauch: höchstens einen Tag.",
              "Feedback: bis wir es ausgewertet haben, spätestens nach 12 Monaten.",
              "Technische Protokolle: Nur kurz, so wie es der jeweilige Dienstleister vorsieht.",
            ],
          },
        ],
      },
      {
        heading: "6. Kinder und Jugendliche",
        parts: [
          {
            text: [
              "Laurive richtet sich an Jugendliche und junge Erwachsene ab 13 Jahren.",
              "Beim Registrieren bestätigst du, dass du mindestens 13 Jahre alt bist. Bist du jünger als 16, bestätigst du außerdem, dass ein Elternteil oder eine andere sorgeberechtigte Person einverstanden ist, dass du Laurive nutzt. Das ist nötig, weil man in Deutschland erst ab 16 selbst in eine Datenverarbeitung einwilligen kann (Art. 8 DSGVO), etwa beim Einschalten von Mitteilungen. Wann diese Bestätigung erfolgt ist, speichern wir zusammen mit deinem Konto.",
            ],
          },
        ],
      },
      {
        heading: "7. Deine Rechte",
        parts: [
          {
            text: ["Du hast das Recht auf:"],
            list: [
              "Auskunft, welche Daten wir über dich speichern (Art. 15 DSGVO),",
              "Berichtigung falscher Daten (Art. 16 DSGVO),",
              "Löschung deiner Daten (Art. 17 DSGVO) – direkt in der App unter Settings,",
              "Einschränkung der Verarbeitung (Art. 18 DSGVO),",
              "Datenübertragbarkeit (Art. 20 DSGVO) – Export direkt in der App unter Settings,",
              "Widerspruch gegen Verarbeitungen auf Grundlage berechtigter Interessen (Art. 21 DSGVO),",
              "Widerruf einer Einwilligung jederzeit mit Wirkung für die Zukunft (Art. 7 Abs. 3 DSGVO), z. B. indem du Mitteilungen ausschaltest.",
            ],
          },
          {
            text: [
              "Schreib uns dafür an die E-Mail-Adresse in Abschnitt 1.",
              "Du kannst dich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren (Art. 77 DSGVO), zum Beispiel in dem EU-Land, in dem du wohnst.",
            ],
          },
        ],
      },
      {
        heading: "8. Musst du Daten angeben?",
        parts: [
          {
            text: [
              "Für ein Konto brauchen wir einen Benutzernamen und ein Passwort. Ohne sie kannst du die App nicht nutzen. Alles andere (dein Name, Ziele, Fragebogen, Mitteilungen) ist freiwillig. Es gibt keine automatisierten Entscheidungen im Sinne von Art. 22 DSGVO.",
            ],
          },
        ],
      },
      {
        heading: "9. Sicherheit",
        parts: [
          {
            list: [
              "Alle Verbindungen sind verschlüsselt (HTTPS).",
              "Passwörter und Wiederherstellungscodes werden nur als Hash gespeichert.",
              "In der Datenbank kann jedes Konto nur seine eigenen Daten sehen (Row Level Security).",
            ],
          },
        ],
      },
      {
        heading: "10. Änderungen",
        parts: [
          {
            text: ["Wenn sich die App ändert, passen wir diese Datenschutzerklärung an. Es gilt immer die aktuelle Fassung in der App."],
          },
        ],
      },
    ],
  },
};
