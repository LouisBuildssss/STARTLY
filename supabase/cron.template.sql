-- =====================================================================
-- Laurive – Der "Wecker": Supabase ruft jede Minute unseren Server auf,
-- damit Erinnerungen pünktlich verschickt werden.
-- Die Namen "startly-tick" und "startly_cron_secret" stammen vom alten
-- Arbeitstitel und bleiben so, weil der Job in der Datenbank schon so heißt.
-- __CRON_SECRET__ und __APP_URL__ werden beim Vorbereiten automatisch ersetzt
-- (das echte Passwort steht nie in GitHub).
-- =====================================================================

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- Das Passwort für den Wecker sicher im Tresor ("Vault") von Supabase ablegen.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'startly_cron_secret') then
    perform vault.create_secret('__CRON_SECRET__', 'startly_cron_secret', 'Passwort für /api/cron/tick');
  end if;
end;
$$;

-- Jede Minute: POST an unseren Server, mit dem Passwort aus dem Tresor.
select cron.schedule(
  'startly-tick',
  '* * * * *',
  $job$
  select net.http_post(
    url := '__APP_URL__/api/cron/tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'startly_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 15000
  );
  $job$
);
