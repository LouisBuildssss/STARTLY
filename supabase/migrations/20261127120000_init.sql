-- =====================================================================
-- Laurive (früher "Startly") – Grundgerüst der Datenbank
-- Jede Tabelle hat "Row Level Security" (RLS): Regeln, die dafür sorgen,
-- dass jedes Konto nur seine eigenen Zeilen sehen und ändern kann.
--
-- Dieses Skript darf man mehrmals ausführen: Was es schon gibt, wird
-- übersprungen, was fehlt, wird ergänzt.
-- =====================================================================

-- ---------- Tabellen ----------

-- Profile (Einstellungen pro Konto)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  timezone text not null default 'UTC',
  planning_time time not null default '07:00',
  review_time time not null default '20:00',
  nag_interval_minutes int not null default 10 check (nag_interval_minutes between 5 and 60),
  nag_max int not null default 3 check (nag_max between 1 and 10),
  onboarding_done boolean not null default false,
  created_at timestamptz not null default now()
);

-- Ziele (Jahr / Monat / Woche)
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  level text not null check (level in ('year', 'month', 'week')),
  title text not null check (char_length(title) between 1 and 200),
  period_start date not null,
  parent_goal_id uuid references public.goals (id) on delete set null,
  status text not null default 'active' check (status in ('active', 'done', 'dropped')),
  created_at timestamptz not null default now()
);
create index if not exists goals_user_period on public.goals (user_id, level, period_start);

-- Aufgaben
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  scheduled_at timestamptz not null,
  goal_id uuid references public.goals (id) on delete set null,
  status text not null default 'open' check (status in ('open', 'done', 'dropped')),
  reminders_sent int not null default 0,
  last_reminded_at timestamptz,
  snoozed_until timestamptz,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists tasks_user_time on public.tasks (user_id, scheduled_at);
create index if not exists tasks_due on public.tasks (status, scheduled_at);

-- Push-Abos (Geräte, die Mitteilungen bekommen)
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  device_info text,
  created_at timestamptz not null default now()
);

-- Protokoll der Tages-/Wochen-Mitteilungen (gegen doppelte)
create table if not exists public.notification_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null check (type in ('planning', 'weekly', 'monthly', 'review')),
  sent_for_date date not null,
  created_at timestamptz not null default now(),
  unique (user_id, type, sent_for_date)
);

-- Fragebogen-Antworten
create table if not exists public.questionnaire_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  answers jsonb not null,
  created_at timestamptz not null default now()
);

-- KI-Nutzung pro Tag (für das Tageslimit)
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  count int not null default 0,
  primary key (user_id, date)
);

-- Wiederherstellungscodes (nur als Hash, nur der Server darf ran)
create table if not exists public.recovery_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists recovery_codes_user on public.recovery_codes (user_id);

-- Begrenzung von Versuchen (gegen Durchprobieren)
create table if not exists public.rate_limits (
  key text primary key,
  window_start timestamptz not null,
  count int not null
);

-- ---------- Row Level Security einschalten ----------
alter table public.profiles enable row level security;
alter table public.goals enable row level security;
alter table public.tasks enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_log enable row level security;
alter table public.questionnaire_answers enable row level security;
alter table public.ai_usage enable row level security;
alter table public.recovery_codes enable row level security;
alter table public.rate_limits enable row level security;

-- ---------- Regeln (Policies): jeder sieht nur seine eigenen Daten ----------
do $$
declare
  p record;
begin
  for p in
    select * from (values
      ('profiles', 'profiles: read own', 'create policy "profiles: read own" on public.profiles for select to authenticated using (id = (select auth.uid()))'),
      ('profiles', 'profiles: update own', 'create policy "profiles: update own" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()))'),
      ('goals', 'goals: own', 'create policy "goals: own" on public.goals for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))'),
      ('tasks', 'tasks: own', 'create policy "tasks: own" on public.tasks for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))'),
      ('push_subscriptions', 'push: read own', 'create policy "push: read own" on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()))'),
      ('push_subscriptions', 'push: delete own', 'create policy "push: delete own" on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()))'),
      ('notification_log', 'notification_log: read own', 'create policy "notification_log: read own" on public.notification_log for select to authenticated using (user_id = (select auth.uid()))'),
      ('questionnaire_answers', 'questionnaire: own', 'create policy "questionnaire: own" on public.questionnaire_answers for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))'),
      ('ai_usage', 'ai_usage: read own', 'create policy "ai_usage: read own" on public.ai_usage for select to authenticated using (user_id = (select auth.uid()))')
    ) as v(tbl, name, stmt)
  loop
    if not exists (
      select 1 from pg_policies where schemaname = 'public' and tablename = p.tbl and policyname = p.name
    ) then
      execute p.stmt;
    end if;
  end loop;
end;
$$;

-- ---------- Rechte: was die App (Rolle "authenticated") darf ----------
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;

-- Erst alles wegnehmen, dann genau das erlauben, was gebraucht wird.
revoke all on public.profiles, public.goals, public.tasks, public.push_subscriptions,
  public.notification_log, public.questionnaire_answers, public.ai_usage,
  public.recovery_codes, public.rate_limits from anon, authenticated;

grant select on public.profiles to authenticated;
-- Benutzername und ID darf man aus der App heraus nicht ändern, nur die Einstellungen.
grant update (timezone, planning_time, review_time, nag_interval_minutes, nag_max, onboarding_done)
  on public.profiles to authenticated;
grant select, insert, update, delete on public.goals, public.tasks, public.questionnaire_answers to authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant select on public.notification_log, public.ai_usage to authenticated;
-- recovery_codes und rate_limits: absichtlich keine Rechte für die App.

-- ---------- Wenn die Uhrzeit geändert wird, fängt das Nachhaken von vorne an ----------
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
  end if;
  if new.status = 'done' and old.status <> 'done' then
    new.done_at := now();
  elsif new.status <> 'done' then
    new.done_at := null;
  end if;
  return new;
end;
$$;

create or replace trigger tasks_before_update
  before update on public.tasks
  for each row execute function public.tasks_before_update();

-- =====================================================================
-- Funktionen, die nur der Server (mit dem geheimen Schlüssel) aufrufen darf
-- =====================================================================

-- Zählt einen Versuch. Gibt true zurück, solange das Limit nicht überschritten ist.
create or replace function public.hit_rate_limit(p_key text, p_max int, p_window_seconds int)
returns boolean
language plpgsql
set search_path = public
as $$
declare
  c int;
begin
  insert into rate_limits as r (key, window_start, count)
  values (p_key, now(), 1)
  on conflict (key) do update set
    count = case when r.window_start < now() - make_interval(secs => p_window_seconds)
                 then 1 else r.count + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds)
                        then now() else r.window_start end
  returning r.count into c;
  return c <= p_max;
end;
$$;

-- Zählt eine KI-Anfrage. Gibt false zurück, wenn das Tageslimit erreicht ist.
create or replace function public.use_ai_quota(p_user uuid, p_limit int)
returns boolean
language plpgsql
set search_path = public
as $$
declare
  c int;
begin
  insert into ai_usage as a (user_id, date, count)
  values (p_user, current_date, 1)
  on conflict (user_id, date) do update set count = a.count + 1
  where a.count < p_limit
  returning a.count into c;
  return c is not null;
end;
$$;

-- Findet alle Aufgaben, an die jetzt erinnert werden muss, und markiert sie
-- gleichzeitig als "erinnert" (damit nie doppelt geschickt wird).
create or replace function public.claim_due_reminders()
returns table (task_id uuid, user_id uuid, title text, reminder_number int, nag_max int, open_today int)
language sql
set search_path = public
as $$
  with due as (
    select t.id
    from tasks t
    join profiles p on p.id = t.user_id
    where t.status = 'open'
      and t.scheduled_at <= now()
      and t.scheduled_at > now() - interval '12 hours'
      -- Aufgaben, die erst nach ihrer Uhrzeit eingetragen wurden, nicht nachträglich anmahnen
      and t.scheduled_at >= t.created_at - interval '5 minutes'
      and t.reminders_sent < p.nag_max
      and (t.last_reminded_at is null
           or t.last_reminded_at <= now() - make_interval(mins => p.nag_interval_minutes))
      and (t.snoozed_until is null or t.snoozed_until <= now())
    for update of t skip locked
  ),
  upd as (
    update tasks t
    set reminders_sent = t.reminders_sent + 1,
        last_reminded_at = now()
    from due
    where t.id = due.id
    returning t.id, t.user_id, t.title, t.reminders_sent
  )
  select upd.id, upd.user_id, upd.title, upd.reminders_sent, p.nag_max,
         (select count(*)::int from tasks o
           where o.user_id = upd.user_id
             and o.status = 'open'
             and (o.scheduled_at at time zone p.timezone)::date = (now() at time zone p.timezone)::date)
  from upd
  join profiles p on p.id = upd.user_id;
$$;

-- Findet Planungs-, Wochen-, Monats- und Rückblick-Mitteilungen, die jetzt fällig sind
-- (nach Ortszeit des Nutzers), und merkt sich, dass sie verschickt werden.
create or replace function public.claim_scheduled_notifications()
returns table (user_id uuid, kind text, open_today int)
language sql
set search_path = public
as $$
  with lp as (
    select p.id,
           p.timezone,
           (now() at time zone p.timezone) as ts,
           extract(epoch from ((now() at time zone p.timezone)::time - p.planning_time)) / 60 as min_after_planning,
           extract(epoch from ((now() at time zone p.timezone)::time - p.review_time)) / 60 as min_after_review
    from profiles p
    where p.onboarding_done
      and exists (select 1 from push_subscriptions s where s.user_id = p.id)
  ),
  candidates as (
    select id, 'planning'::text as kind, ts::date as d from lp
      where min_after_planning >= 0 and min_after_planning < 30 and extract(isodow from ts) <> 7
    union all
    select id, 'weekly', ts::date from lp
      where min_after_planning >= 0 and min_after_planning < 30 and extract(isodow from ts) = 7
    union all
    select id, 'monthly', ts::date from lp
      where min_after_planning >= 0 and min_after_planning < 30 and extract(day from ts) = 1
    union all
    select id, 'review', ts::date from lp
      where min_after_review >= 0 and min_after_review < 30
  ),
  ins as (
    insert into notification_log (user_id, type, sent_for_date)
    select id, kind, d from candidates
    on conflict (user_id, type, sent_for_date) do nothing
    returning notification_log.user_id, notification_log.type
  )
  select ins.user_id, ins.type,
         (select count(*)::int from tasks o
           where o.user_id = ins.user_id
             and o.status = 'open'
             and (o.scheduled_at at time zone p.timezone)::date = (now() at time zone p.timezone)::date)
  from ins
  join profiles p on p.id = ins.user_id;
$$;

revoke execute on function public.hit_rate_limit(text, int, int) from public, anon, authenticated;
revoke execute on function public.use_ai_quota(uuid, int) from public, anon, authenticated;
revoke execute on function public.claim_due_reminders() from public, anon, authenticated;
revoke execute on function public.claim_scheduled_notifications() from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, int, int) to service_role;
grant execute on function public.use_ai_quota(uuid, int) to service_role;
grant execute on function public.claim_due_reminders() to service_role;
grant execute on function public.claim_scheduled_notifications() to service_role;

-- Der Daten-Schnittstelle (API) sagen, dass sich die Tabellen geändert haben.
notify pgrst, 'reload schema';
