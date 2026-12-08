-- SCENEDROME Hub · update: change marker on every synced table (powers the device cache / incremental sync)
-- Run once in Supabase -> SQL Editor. Safe to run again. Changes no data, only adds an updated_at column + trigger.
create or replace function public.hub_touch() returns trigger language plpgsql as $$
begin new.updated_at := clock_timestamp(); return new; end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','projects','tasks','messages','dms','leaves','files','devices','marketing','expenses','money_entries','evals'] loop
    continue when to_regclass('public.' || t) is null; -- skip tables this database doesn't have
    execute format('alter table public.%I add column if not exists updated_at timestamptz not null default clock_timestamp()', t);
    execute format('create index if not exists %I on public.%I (updated_at)', t || '_upd_idx', t);
    execute format('drop trigger if exists hub_touch on public.%I', t);
    execute format('create trigger hub_touch before insert or update on public.%I for each row execute function public.hub_touch()', t);
  end loop;
end $$;
