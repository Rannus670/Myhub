-- Web push'i tellimused (igal seadmel oma rida).
create table public.push_subscriptions (
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

create policy "push_subscriptions_own" on public.push_subscriptions
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- pg_cron/pg_net ja ajastus on ainult pilves saadaval; kohalikus testkeskkonnas (pglite) neid pole, seega ignoreeri vigu.
do $$
begin
  create extension if not exists pg_cron;
  create extension if not exists pg_net;
exception when others then null;
end $$;

do $$
begin
  perform cron.schedule(
    'daily-reminders',
    '0 6 * * *',
    $sql$
    select net.http_post(
      url := 'https://izhucuibaswqwmablrna.supabase.co/functions/v1/send-reminders',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
      ),
      body := '{}'::jsonb
    );
    $sql$
  );
exception when others then null;
end $$;
