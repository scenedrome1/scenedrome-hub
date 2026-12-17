-- Record of database objects that already exist on the live project but were never saved in the repo
-- (sign-in rate limit used by hub-public, and the shared secret between the notifications trigger and hub-push).
-- Safe to run more than once. Nothing here changes data that already exists.

-- sign-in / sign-up attempt counter (hub-public)
create table if not exists public.hub_rate_hits (key text, ts timestamptz default now());
create index if not exists hub_rate_hits_key on public.hub_rate_hits (key, ts);
create index if not exists hub_rate_hits_ts on public.hub_rate_hits (ts);
alter table public.hub_rate_hits enable row level security;   -- no policies: only the server (service role) uses it

create or replace function public.hub_rate_hit(p_key text, p_max integer, p_window integer)
returns boolean language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  perform pg_advisory_xact_lock(hashtext(p_key));   -- parallel tries for one key are counted one by one
  delete from public.hub_rate_hits where ts < now() - interval '1 day';
  if (select count(*) from public.hub_rate_hits h where h.key = p_key and h.ts > now() - make_interval(secs => p_window)) >= p_max then
    return false;
  end if;
  insert into public.hub_rate_hits (key) values (p_key);
  return true;
end $$;

create or replace function public.hub_rate_forget(p_key text)
returns void language sql security definer set search_path to 'public', 'pg_temp' as $$
  delete from public.hub_rate_hits where ctid = (select h.ctid from public.hub_rate_hits h where h.key = p_key order by h.ts desc limit 1)
$$;
revoke all on function public.hub_rate_hit(text, integer, integer), public.hub_rate_forget(text) from public, anon, authenticated;
grant execute on function public.hub_rate_hit(text, integer, integer), public.hub_rate_forget(text) to service_role;

-- shared secret the trigger sends to hub-push (created once, random, never in the repo)
insert into public.push_config (id, data)
values ('trigger', jsonb_build_object('secret', replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')))
on conflict (id) do nothing;

create or replace function public.hub_push_notify()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare s text;
begin
  select data->>'secret' into s from public.push_config where id = 'trigger';
  perform net.http_post(
    url := 'https://oaeultdysisztqogbtak.supabase.co/functions/v1/hub-push',
    body := jsonb_build_object('id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-hub-push-secret', coalesce(s, '')));
  return new;
end $$;

drop trigger if exists hub_push_notify on public.notifications;
create trigger hub_push_notify after insert on public.notifications for each row execute function public.hub_push_notify();
