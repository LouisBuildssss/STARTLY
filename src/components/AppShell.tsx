"use client";
// Der Rahmen um alle Bildschirme für angemeldete Nutzer:
// - prüft, ob jemand angemeldet ist (sonst → Willkommensseite)
// - lädt das Profil (Zeitzone, Uhrzeiten …) und stellt es allen Seiten bereit
// - merkt sich beides auf dem Gerät, damit die App beim nächsten Öffnen sofort da ist
// - schickt neue Nutzer zuerst durch die Einrichtung
// - zeigt unten die Navigation

import { createContext, use, useCallback, useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { AlarmOverlay } from "@/components/AlarmOverlay";
import { BottomNav } from "@/components/BottomNav";
import { FeedbackPrompt } from "@/components/FeedbackSheet";
import { FocusTimer } from "@/components/FocusTimer";
import { Button, Spinner } from "@/components/ui";
import { registerServiceWorker, syncPushSubscription } from "@/lib/push/client";
import { createClient } from "@/lib/supabase/client";
import { recoverThoughts } from "@/lib/thoughts";
import type { Profile } from "@/lib/types";
import { t } from "@/messages/en";

type Session = {
  userId: string;
  profile: Profile;
  setProfile: (p: Profile) => void;
  /** Alarm an/aus (Standard: an). Steht in den Konto-Daten (user_metadata.alarm_enabled). */
  alarmEnabled: boolean;
  setAlarmEnabled: (on: boolean) => void;
  /** Freiwilliger Name für die Begrüßung ("" = keiner). Steht in user_metadata.display_name. */
  displayName: string;
  setDisplayName: (name: string) => void;
};

const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const ctx = use(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside AppShell");
  return ctx;
}

const NAV_PAGES = ["/today", "/goals", "/board", "/review", "/settings"];
const ONBOARDING_PAGES = ["/setup", "/ideas"];

type State =
  | { status: "loading" }
  | { status: "error" }
  | {
      status: "ready";
      userId: string;
      profile: Profile;
      alarmEnabled: boolean;
      displayName: string;
      /** Wann die Umfrage von selbst aufgeploppt ist (null = noch nie). */
      feedbackAskedAt: string | null;
      createdAt: string;
    };

type Ready = Extract<State, { status: "ready" }>;

// Stand vom letzten Mal. Ohne ihn müsste man bei jedem Öffnen erst auf das Internet warten,
// bevor man irgendetwas antippen kann. Beim Abmelden wird er gelöscht.
const LAST_KEY = "laurive:last-session";

function recall(): Ready | null {
  try {
    const last = JSON.parse(window.localStorage.getItem(LAST_KEY) ?? "null") as Ready | null;
    return last?.status === "ready" && last.userId && last.profile?.onboarding_done ? last : null;
  } catch {
    return null;
  }
}

function remember(state: Ready | null) {
  try {
    if (state) window.localStorage.setItem(LAST_KEY, JSON.stringify(state));
    else window.localStorage.removeItem(LAST_KEY);
  } catch {}
}

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    (async () => {
      const last = recall();
      if (last) setState(last);
      const { data, error: sessionError } = await supabase.auth.getSession();
      const session = data.session;
      if (!session) {
        // Nur gerade kein Internet? Dann nicht hinauswerfen, sondern mit dem Stand vom letzten Mal weitermachen.
        if (last && isAuthRetryableFetchError(sessionError)) return;
        remember(null);
        router.replace("/welcome");
        return;
      }
      const known = last?.userId === session.user.id;
      if (last && !known) setState({ status: "loading" }); // jemand anderes hat sich angemeldet
      const { data: profile, error } = await supabase.from("profiles").select("*").eq("id", session.user.id).single();
      if (cancelled) return;
      if (error) {
        // Kein Profil vorhanden → Konto kaputt/gelöscht → abmelden. Sonst: wohl kein Internet.
        if (error.code === "PGRST116") {
          await supabase.auth.signOut();
          router.replace("/welcome");
        } else if (!known) {
          setState({ status: "error" });
        }
        return;
      }
      setState({
        status: "ready",
        userId: session.user.id,
        profile: profile as Profile,
        alarmEnabled: session.user.user_metadata?.alarm_enabled !== false,
        displayName: typeof session.user.user_metadata?.display_name === "string" ? session.user.user_metadata.display_name : "",
        feedbackAskedAt: typeof session.user.user_metadata?.feedback_asked_at === "string" ? session.user.user_metadata.feedback_asked_at : null,
        createdAt: session.user.created_at,
      });
    })();

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_OUT") return;
      remember(null);
      router.replace("/welcome");
    });
    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, [router, attempt]);

  useEffect(() => {
    if (state.status === "ready") remember(state);
  }, [state]);

  // Nach einem Absturz: aufgeschriebene Gedanken aus der Sicherheitskopie holen.
  const userId = state.status === "ready" ? state.userId : null;
  useEffect(() => {
    if (userId) void recoverThoughts(userId);
  }, [userId]);

  // Neue Nutzer zuerst durch die Einrichtung schicken.
  const needsSetup = state.status === "ready" && !state.profile.onboarding_done && !ONBOARDING_PAGES.includes(pathname);
  useEffect(() => {
    if (needsSetup) router.replace("/setup");
  }, [needsSetup, router]);

  // Hilfsprogramm für Mitteilungen starten und Gerät beim Server aktuell halten.
  const ready = state.status === "ready";
  useEffect(() => {
    if (!ready) return;
    registerServiceWorker().then(() => syncPushSubscription());
  }, [ready]);

  const setProfile = useCallback(
    (profile: Profile) => setState((s) => (s.status === "ready" ? { ...s, profile } : s)),
    [],
  );
  const setAlarmEnabled = useCallback(
    (alarmEnabled: boolean) => setState((s) => (s.status === "ready" ? { ...s, alarmEnabled } : s)),
    [],
  );
  const setDisplayName = useCallback(
    (displayName: string) => setState((s) => (s.status === "ready" ? { ...s, displayName } : s)),
    [],
  );

  if (state.status === "error") {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <p>{t.common.offline}</p>
        <Button onClick={() => { setState({ status: "loading" }); setAttempt((a) => a + 1); }}>{t.common.tryAgain}</Button>
      </main>
    );
  }
  if (state.status === "loading" || needsSetup) return <Spinner label={t.common.loading} />;

  const showNav = NAV_PAGES.includes(pathname);
  return (
    <SessionContext
      value={{
        userId: state.userId,
        profile: state.profile,
        setProfile,
        alarmEnabled: state.alarmEnabled,
        setAlarmEnabled,
        displayName: state.displayName,
        setDisplayName,
      }}
    >
      <main
        className={`mx-auto w-full max-w-md flex-1 px-5 pt-[calc(1.75rem+env(safe-area-inset-top))] ${
          showNav ? "pb-[calc(7rem+env(safe-area-inset-bottom))]" : "pb-[calc(2.5rem+env(safe-area-inset-bottom))]"
        }`}
      >
        {children}
      </main>
      {showNav ? <BottomNav /> : null}
      <FocusTimer />
      <AlarmOverlay />
      <FeedbackPrompt userId={state.userId} askedAt={state.feedbackAskedAt} createdAt={state.createdAt} />
    </SessionContext>
  );
}
