-- anyone ticked as Management gets the General Manager's Review access on every project
create or replace function public.media_mgr(pid text) returns boolean language sql stable security definer set search_path = public as $$
  select public.is_owner()
    or public.is_general_manager()
    or exists (select 1 from profiles where id = auth.uid() and role = 'manager' and not suspended)
    or exists (select 1 from projects p where p.id = pid and p.producer = auth.uid()::text) $$;
