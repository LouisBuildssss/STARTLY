-- =====================================================================
-- HINWEIS (07.12.2026): Die Buddy-Funktion wurde auf Louis' Wunsch direkt wieder
-- aus der App entfernt (stattdessen: Alarm). Diese Migration wurde aber schon
-- angewendet – die Tabellen existieren, sind leer und werden nicht benutzt.
-- Die Datei bleibt, damit das Repo zur Datenbank passt.
-- =====================================================================
-- Laurive – Aufpasser-Freunde ("Buddies")
-- Zwei Konten verbinden sich gegenseitig als Aufpasser (mit einem Code).
-- Ignoriert jemand eine Aufgabe trotz aller Erinnerungen, bekommt der
-- Aufpasser EINE Mitteilung – nur Benutzername und Uhrzeit, kein Aufgabentitel.
-- Wiederholbar (idempotent): darf mehrmals ausgeführt werden.
-- Nur der Server (geheimer Schlüssel) darf an die neuen Tabellen.
-- =====================================================================

-- Pro Richtung eine Zeile: Louis -> Max und Max -> Louis. Jeder hat höchstens einen Aufpasser.
create table if not exists public.buddies (
  user_id uuid primary key references auth.users (id) on delete cascade,
  buddy_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (user_id <> buddy_id)
);
create index if not exists buddies_buddy_id_idx on public.buddies (buddy_id);

-- Der eigene Einladungs-Code (6 Zeichen), den man Freunden gibt.
create table if not exists public.buddy_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z0-9]{6}$'),
  created_at timestamptz not null default now()
);

-- Merkt sich, ob der Aufpasser für diese Aufgabe schon Bescheid bekommen hat.
alter table public.tasks add column if not exists buddy_notified_at timestamptz;

alter table public.buddies enable row level security;
alter table public.buddy_codes enable row level security;
revoke all on public.buddies, public.buddy_codes from anon, authenticated;
grant all on public.buddies, public.buddy_codes to service_role;

-- Wird die Uhrzeit geändert, fängt das Nachhaken von vorne an – auch für den Aufpasser.
create or replace function public.tasks_before_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.scheduled_at is distinct from old.scheduled_at then
    new.reminders_sent := 0;
    new.last_reminded_at := null;
    new.snoozed_until := null;
    new.buddy_notified_at := null;
  end if;
  if new.status = 'done' and old.status <> 'done' then
    new.done_at := now();
  elsif new.status <> 'done' then
    new.done_at := null;
  end if;
  return new;
end;
$$;

-- Findet Aufgaben, bei denen alle Erinnerungen ignoriert wurden und seit der letzten
-- noch einmal der eingestellte Abstand vergangen ist – und merkt sich, dass der
-- Aufpasser jetzt Bescheid bekommt (damit es nie doppelt passiert).
create or replace function public.claim_buddy_alerts()
returns table (task_id uuid, user_id uuid, buddy_id uuid, username text, scheduled_at timestamptz, timezone text)
language sql
set search_path = public
as $$
  with due as (
    select t.id
    from tasks t
    join profiles p on p.id = t.user_id
    join buddies b on b.user_id = t.user_id
    where t.status = 'open'
      and t.buddy_notified_at is null
      and t.reminders_sent >= p.nag_max
      and t.last_reminded_at <= now() - make_interval(mins => p.nag_interval_minutes)
      and t.scheduled_at > now() - interval '12 hours'
      and (t.snoozed_until is null or t.snoozed_until <= now())
    for update of t skip locked
  ),
  upd as (
    update tasks t
    set buddy_notified_at = now()
    from due
    where t.id = due.id
    returning t.id, t.user_id, t.scheduled_at
  )
  select upd.id, upd.user_id, b.buddy_id, p.username, upd.scheduled_at, p.timezone
  from upd
  join profiles p on p.id = upd.user_id
  join buddies b on b.user_id = upd.user_id;
$$;

revoke execute on function public.claim_buddy_alerts() from public, anon, authenticated;
grant execute on function public.claim_buddy_alerts() to service_role;

-- Der Daten-Schnittstelle (API) sagen, dass sich etwas geändert hat.
notify pgrst, 'reload schema';
