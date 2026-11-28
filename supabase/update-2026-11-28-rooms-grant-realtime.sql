-- SCENEDROME Hub · update 28 Nov 2026. Run once in Supabase → SQL Editor; safe to run again.
--
-- 1) Rooms & bookings: the row rules from update-2026-11-rooms.sql exist, but the
--    table permission was missing, so every signed-in person got
--    "42501 permission denied" (HTTP 403). This restores the grant that script
--    intended. Who sees which rows is still decided by the existing row rules
--    (staff / room-schedule permissions only).
grant select, insert, update, delete on public.rooms, public.bookings to authenticated;

-- 2) Live updates: make sure every list the Hub keeps in sync is in the realtime
--    publication, so the Hub can stop re-downloading everything every minute.
--    Realtime still applies each person's row rules.
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','projects','tasks','messages','dms','notifications','leaves','files',
    'devices','marketing','expenses','money_entries','evals','rooms','bookings','client_notes',
    'settings','fin_rows','fin_meta','project_money','project_costs','fin_books'
  ] loop
    if to_regclass('public.'||t) is not null and not exists (
      select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
      raise notice 'added % to realtime', t;
    end if;
  end loop;
end $$;

-- 3) Check (read-only): every row should say "live"
select t as list,
       case when to_regclass('public.'||t) is null then 'no such table'
            when exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then 'live'
            else 'MISSING' end as realtime,
       case when to_regclass('public.'||t) is null then '-'
            when has_table_privilege('authenticated','public.'||t,'select') then 'ok' else 'NO SELECT' end as signed_in_can_read
from unnest(array[
  'profiles','projects','tasks','messages','dms','notifications','leaves','files',
  'devices','marketing','expenses','money_entries','evals','rooms','bookings','client_notes',
  'settings','fin_rows','fin_meta','project_money','project_costs','fin_books'
]) as t
order by 2 desc, 1;
