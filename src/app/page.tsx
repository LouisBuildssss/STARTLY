import { SystemCheck } from "@/components/SystemCheck";
import { t } from "@/messages/en";

// Die Startseite. Phase 0: nur "Hello world" + Verbindungs-Test.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 px-6 py-16">
      <div>
        <h1 className="text-4xl font-bold tracking-tight">{t.app.name}</h1>
        <p className="mt-2 text-lg text-zinc-600 dark:text-zinc-400">{t.app.tagline}</p>
      </div>
      <p>{t.home.comingSoon}</p>
      <SystemCheck />
    </main>
  );
}
