-- SCENEDROME Hub · update: "Files & links" (and the other access ticks) now also hold for people who are
-- neither the project's main contact nor in its client crew. Their ticks are stored in data.memberPerms.
-- Run once; safe to run again.
create or replace function public.client_perm(pid text, k text) returns boolean language sql stable security definer set search_path = public as $$
  select case when coalesce(public.my_role(), '') <> 'client' then true else coalesce((
    select coalesce(
      (select (e->'perms'->>k)::boolean from jsonb_array_elements(coalesce(p.data->'clientCrew', '[]'::jsonb)) e where e->>'id' = auth.uid()::text limit 1),
      case when p.client = auth.uid()::text then coalesce((p.data->'mainPerms'->>k)::boolean, true) end,
      (p.data->'memberPerms'->auth.uid()::text->>k)::boolean)
    from projects p where p.id = pid), false) end $$;
