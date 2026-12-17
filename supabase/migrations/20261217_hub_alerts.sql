-- Timed alerts: "send this notification to these people at this time".
-- First user: the Copy / Convert timer ("Convert Day14 ready"). Reusable by any later feature:
-- insert a row with ref + at + to_users + label; the server delivers it once, on time, even
-- when nobody has the Hub open. Rows live in their own table, so they never touch project data.

create table if not exists public.hub_alerts (
  ref        text primary key,                       -- one alert per thing, e.g. tm:<project>:<day>:<step>
  at         timestamptz not null,                   -- deliver at/after this moment
  to_users   text[] not null,
  by_user    text not null,                          -- who started it; shown in the notification header
  project_id text not null,
  label      text not null check (label ~ '^[A-Za-z0-9 .:_-]{1,60}$'),   -- e.g. "Convert Day14 ready"
  tab        text not null default 'breakdown' check (tab ~ '^[A-Za-z_]{1,20}$'),
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);
create index if not exists hub_alerts_due on public.hub_alerts (at) where sent_at is null;

alter table public.hub_alerts enable row level security;

drop policy if exists hub_alerts_sel on public.hub_alerts;
create policy hub_alerts_sel on public.hub_alerts for select to authenticated
  using (public.hub_active());

drop policy if exists hub_alerts_ins on public.hub_alerts;
create policy hub_alerts_ins on public.hub_alerts for insert to authenticated
  with check (public.hub_active() and by_user = auth.uid()::text and sent_at is null
    and cardinality(to_users) between 1 and 40
    and at between now() - interval '1 day' and now() + interval '14 days'
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role not in ('client','partner')));

drop policy if exists hub_alerts_upd on public.hub_alerts;
create policy hub_alerts_upd on public.hub_alerts for update to authenticated
  using (by_user = auth.uid()::text and sent_at is null)
  with check (by_user = auth.uid()::text and sent_at is null
    and cardinality(to_users) between 1 and 40
    and at between now() - interval '1 day' and now() + interval '14 days');

drop policy if exists hub_alerts_del on public.hub_alerts;
create policy hub_alerts_del on public.hub_alerts for delete to authenticated
  using (public.hub_active() and sent_at is null);

-- Delivery: runs every minute, as the database owner. The notification text and link are built
-- here from the row's fields, never taken as free text from the browser.
create or replace function public.hub_alerts_fire(p_dry boolean default false)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; u text; n int := 0; ms bigint; nm text; pn text; nid text; txt text; lk jsonb;
begin
  for r in select * from public.hub_alerts where sent_at is null and at <= now() order by at limit 200 for update skip locked loop
    select left(btrim(regexp_replace(coalesce(p.data->>'name',''), '[[:space:]]+', ' ', 'g')), 40) into nm from public.profiles p where p.id::text = r.by_user;
    select left(p.data->>'name', 80) into pn from public.projects p where p.id = r.project_id;
    txt := coalesce(nullif(nm,''),'Someone') || ' ' || r.label || coalesce(' — ' || nullif(pn,''), '');
    lk  := jsonb_build_object('v','project','p',r.project_id,'tab',r.tab);
    ms  := (extract(epoch from now()) * 1000)::bigint;
    foreach u in array r.to_users loop
      continue when not exists (select 1 from public.profiles p where p.id::text = u and not p.suspended and p.role not in ('client','partner'));
      n := n + 1;
      if not p_dry then
        nid := 'a' || substr(md5(random()::text || clock_timestamp()::text || u), 1, 9);
        insert into public.notifications (id, to_user, data) values (nid, u,
          jsonb_build_object('id',nid,'to',u,'by',r.by_user,'ts',ms,'bt',ms,'read',false,'text',txt,'link',lk,
                             'lines', jsonb_build_array(jsonb_build_object('t', r.label, 'l', lk))));
      end if;
    end loop;
    if not p_dry then update public.hub_alerts set sent_at = now() where ref = r.ref; end if;
  end loop;
  if not p_dry then delete from public.hub_alerts where coalesce(sent_at, created_at) < now() - interval '2 days'; end if;
  return n;
end $$;
revoke all on function public.hub_alerts_fire(boolean) from public, anon, authenticated;

select cron.unschedule('hub-alerts-fire') where exists (select 1 from cron.job where jobname = 'hub-alerts-fire');
select cron.schedule('hub-alerts-fire', '* * * * *', $$select public.hub_alerts_fire()$$);
