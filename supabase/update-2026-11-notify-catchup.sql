-- SCENEDROME Hub · update: notification catch-up ("Catch everyone up" in the bell menu)
-- Run once in Supabase → SQL Editor. Safe to run again.
-- Re-sends project alerts from the last p_hours hours to the people who should have had them:
--   • owners: every project alert
--   • everyone else: only projects they are a member of (never clients/partners, never private projects they aren't on)
-- Nothing is sent twice (same text + project already in that person's list is skipped),
-- and no phone push is fired for the old alerts (pushed_at is set).

create or replace function public.hub_catch_up(p_hours int default 72) returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0;
begin
  if not public.is_owner() then raise exception 'owners only'; end if;
  with src as (
    select distinct on (x.data->>'text', x.data->'link'->>'p')
           x.data->>'text' as txt, x.data->'link' as lnk, x.data->'link'->>'p' as pid,
           coalesce((x.data->>'ts')::bigint, (extract(epoch from x.created_at)*1000)::bigint) as ts,
           x.data->>'by' as by, x.created_at
    from notifications x
    where x.created_at > now() - make_interval(hours => p_hours)
      and x.data->'link'->>'v' = 'project' and x.data->'link'->>'p' is not null
      and x.data->>'text' !~* '(assigned you|mentioned you|reacted|removed you|added you|asked|your |quotation|payment|cost|cashflow|EGP|USD)'
    order by x.data->>'text', x.data->'link'->>'p', x.created_at
  ), tgt as (
    select s.*, u.id::text as uid from src s
    join projects p on p.id = s.pid
    join profiles u on not coalesce(u.suspended, false) and u.id::text <> coalesce(s.by, '')
    where ( u.role = 'owner'
            or ( u.role not in ('client','partner') and u.id::text = any(p.members) ) )
      and ( coalesce((p.data->>'private')::boolean, false) = false or u.role = 'owner' or u.id::text = any(p.members) )
  ), ins as (
    insert into notifications (id, to_user, data, created_at, pushed_at)
    select 'n' || substr(md5(t.uid || t.txt || t.pid || t.ts::text), 1, 12), t.uid,
           jsonb_build_object('id', 'n' || substr(md5(t.uid || t.txt || t.pid || t.ts::text), 1, 12),
                              'to', t.uid, 'text', t.txt, 'link', t.lnk, 'ts', t.ts, 'read', false, 'by', t.by),
           t.created_at, now()
    from tgt t
    where not exists (select 1 from notifications o where o.to_user = t.uid and o.data->>'text' = t.txt and o.data->'link'->>'p' = t.pid)
    on conflict (id) do nothing
    returning 1
  ) select count(*) into n from ins;
  return n;
end $$;
grant execute on function public.hub_catch_up(int) to authenticated;
