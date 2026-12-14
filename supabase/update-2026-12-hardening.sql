-- Security hardening, step 1. Safe to apply before the app update: nothing a client sees changes.

-- 1) Profile saves failed for every non-owner: jsonb_each returns (key, value), the rule asked for (k, v).
create or replace function public.protect_fin_access() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_owner() then return new; end if;
  new.access := coalesce((select jsonb_object_agg(e.k, e.v) from jsonb_each(coalesce(new.access,'{}'::jsonb)) as e(k, v) where e.k not like 'fin.%' or e.k = 'fin.expenses'), '{}'::jsonb)
             || coalesce((select jsonb_object_agg(e.k, e.v) from jsonb_each(coalesce(old.access,'{}'::jsonb)) as e(k, v) where e.k like 'fin.%' and e.k <> 'fin.expenses'), '{}'::jsonb);
  return new;
end $$;

-- 2) nobody but the writer (or an owner) may mark a message as deleted
create or replace function public.hub_guard_message() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  new.id := old.id; new.user_id := old.user_id; new.project_id := old.project_id; new.ch := old.ch; new.created_at := old.created_at;
  if old.user_id <> auth.uid()::text and not public.is_owner() then
    new.data := public.hub_keep_keys(new.data, old.data, array['text','att','sticker','ts','del']);
  end if;
  return new;
end $$;

-- 3) leave requests are a team feature; review views need an active account
drop policy if exists hub_sec_leaves on public.leaves;
create policy hub_sec_leaves on public.leaves as restrictive for insert with check (public.is_staff());
drop policy if exists hub_sec_active on public.review_views;
create policy hub_sec_active on public.review_views as restrictive for all using (public.hub_active()) with check (public.hub_active());

-- 4) a client reads the studio people facing them through this, with the private fields left out
create or replace function public.client_staff() returns table (id uuid, email text, role text, job text, suspended boolean, data jsonb)
language sql stable security definer set search_path = public as $$
  select p.id, p.email::text, p.role::text, p.job::text, p.suspended, coalesce((select jsonb_object_agg(e.k, e.v) from jsonb_each(p.data) as e(k, v)
     where e.k = any (array['name','title','titleCustom','dept','photo','color','cover','username','status','lang','headline','bio',
                            'skills','tools','links','phone','jobs','inhouse','joined'])), '{}'::jsonb)
     || case when coalesce(p.data->>'contract','') <> '' then jsonb_build_object('inhouse', p.data->>'contract' <> 'free') else '{}'::jsonb end
  from profiles p
  where public.hub_active() and public.my_role() = 'client' and p.role not in ('client','partner') and public.client_sees_staff(p.id::text) $$;

-- 5) signed-out visitors can no longer call internal functions (hub_active and hub_deal_object_ok are needed by their read rules)
do $$
declare f record;
begin
  for f in select p.oid::regprocedure::text as sig, has_function_privilege('authenticated', p.oid, 'execute') as signed_in,
                  has_function_privilege('service_role', p.oid, 'execute') as server
           from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname not in ('hub_active','hub_deal_object_ok')
             and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    -- keep exactly what signed-in users and the server could already call, nothing more
    if f.signed_in then execute format('grant execute on function %s to authenticated', f.sig); end if;
    if f.server then execute format('grant execute on function %s to service_role', f.sig); end if;
  end loop;
end $$;
