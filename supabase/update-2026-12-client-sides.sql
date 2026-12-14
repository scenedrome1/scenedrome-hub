-- Team side / client side, decided per project by the two lists.
--   on the Team list          -> studio side
--   on the Crew (client) list -> client side: sees only what a client sees on that project
--   on both                   -> both sides, nothing is narrowed
-- Owners and managers are never narrowed. Accounts whose role is client are already covered.
-- Additive: restrictive policies only narrow; dropping them restores the previous rules.

create or replace function public.client_side(pid text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role(), '') not in ('', 'client', 'partner', 'owner', 'manager') and exists (
    select 1 from projects p where p.id = pid
      and (coalesce(p.data->'clientCrew', '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('id', auth.uid()::text))
           or (p.client = auth.uid()::text and not coalesce((p.data->'asCrew'->>(auth.uid()::text))::boolean, false)))
      and not (coalesce(p.data->'team', '[]'::jsonb) ? auth.uid()::text
           or coalesce(p.producer = auth.uid()::text, false) or coalesce(p.data->>'cproducer' = auth.uid()::text, false))) $$;

/* studio-only rights (media library etc.) do not apply where someone is on the client side */
create or replace function public.review_inhouse_on(pid text) returns boolean language sql stable security definer set search_path = public as $$
  select public.review_inhouse() and not public.client_side(pid) $$;

/* the client access ticks apply to them exactly as to a client account */
create or replace function public.client_perm(pid text, k text) returns boolean language sql stable security definer set search_path = public as $$
  select case when coalesce(public.my_role(), '') <> 'client' and not public.client_side(pid) then true else coalesce((
    select coalesce(
      (select (e->'perms'->>k)::boolean from jsonb_array_elements(coalesce(p.data->'clientCrew', '[]'::jsonb)) e where e->>'id' = auth.uid()::text limit 1),
      case when p.client = auth.uid()::text then coalesce((p.data->'mainPerms'->>k)::boolean, true) end,
      (p.data->'memberPerms'->auth.uid()::text->>k)::boolean)
    from projects p where p.id = pid), false) end $$;

create or replace function public.media_ok(pid text, fid text) returns boolean language sql stable security definer set search_path = public as $$
  select (public.review_inhouse_on(pid) and (public.is_owner() or public.media_mgr(pid) or exists (select 1 from projects p where p.id = pid and auth.uid()::text = any(p.members)))
    and public.media_fok(pid, fid))
  or (fid is not null and exists (select 1 from projects p where p.id = pid and auth.uid()::text = any(p.members)) and public.media_flisted(pid, fid)) $$;

/* the three functions below branch on "in-house": make that branch per project, leaving everything else as it is */
do $$
declare f text; def text;
begin
  foreach f in array array['public.media_file_ok(text,text,text,text)', 'public.media_folder_seen(text,text)', 'public.review_ok(text,text)'] loop
    def := pg_get_functiondef(f::regprocedure);
    if def not like '%review_inhouse_on(%' then
      if def not like '%public.review_inhouse()%' and def not like '%review_inhouse()%' then raise exception '% has no in-house check to narrow', f; end if;
      def := replace(replace(def, 'public.review_inhouse()', 'public.review_inhouse_on(pid)'), ' review_inhouse()', ' public.review_inhouse_on(pid)');
      execute def;
    end if;
  end loop;
end $$;

drop policy if exists hub_side_messages on public.messages;
create policy hub_side_messages on public.messages as restrictive for all
  using (not public.client_side(project_id) or (ch = 'client' and public.client_perm(project_id, 'thread')))
  with check (not public.client_side(project_id) or (ch = 'client' and public.client_perm(project_id, 'thread')));
-- their own client thread, without needing the studio's "client threads" permission
drop policy if exists hub_side_thread_read on public.messages;
create policy hub_side_thread_read on public.messages for select
  using (ch = 'client' and public.client_side(project_id) and public.client_perm(project_id, 'thread'));
drop policy if exists hub_side_thread_write on public.messages;
create policy hub_side_thread_write on public.messages for insert
  with check (ch = 'client' and user_id = (auth.uid())::text and public.client_side(project_id) and public.client_perm(project_id, 'thread'));

drop policy if exists hub_side_tasks_read on public.tasks;
create policy hub_side_tasks_read on public.tasks as restrictive for select using (not public.client_side(project_id) or assignee = (auth.uid())::text);
drop policy if exists hub_side_tasks_add on public.tasks;
create policy hub_side_tasks_add on public.tasks as restrictive for insert with check (not public.client_side(project_id));
drop policy if exists hub_side_tasks_edit on public.tasks;
create policy hub_side_tasks_edit on public.tasks as restrictive for update using (not public.client_side(project_id) or assignee = (auth.uid())::text);
drop policy if exists hub_side_tasks_del on public.tasks;
create policy hub_side_tasks_del on public.tasks as restrictive for delete using (not public.client_side(project_id));

drop policy if exists hub_side_files on public.files;
create policy hub_side_files on public.files as restrictive for all
  using (not public.client_side(project_id) or 'client' = any(share)) with check (not public.client_side(project_id) or 'client' = any(share));

drop policy if exists hub_side_money on public.money_entries;
create policy hub_side_money on public.money_entries as restrictive for all using (not public.client_side(project_id)) with check (not public.client_side(project_id));
drop policy if exists hub_side_money on public.project_costs;
create policy hub_side_money on public.project_costs as restrictive for all using (not public.client_side(id)) with check (not public.client_side(id));
drop policy if exists hub_side_money on public.project_money;
create policy hub_side_money on public.project_money as restrictive for all using (not public.client_side(id)) with check (not public.client_side(id));
drop policy if exists hub_side_money on public.fin_rows;
create policy hub_side_money on public.fin_rows as restrictive for all
  using (link is null or not public.client_side(link) or (auth.uid())::text = any(share))
  with check (link is null or not public.client_side(link) or (auth.uid())::text = any(share));
drop policy if exists hub_side_devices on public.devices;
create policy hub_side_devices on public.devices as restrictive for all using (not public.client_side(project_id)) with check (not public.client_side(project_id));
drop policy if exists hub_side_projects_edit on public.projects;
create policy hub_side_projects_edit on public.projects as restrictive for update using (not public.client_side(id));
drop policy if exists hub_side_comments_edit on public.review_comments;
create policy hub_side_comments_edit on public.review_comments as restrictive for update using (not public.client_side(project_id) or user_id = (auth.uid())::text);

/* "what he had on the team side" is restored from the profile: only an owner or a user admin may write it */
create or replace function public.hub_guard_sideback() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_owner() or public.has_perm('admin.users') then return new; end if;
  new.data := (coalesce(new.data, '{}'::jsonb) - 'sideBak') || case when old.data ? 'sideBak' then jsonb_build_object('sideBak', old.data->'sideBak') else '{}'::jsonb end;
  return new;
end $$;
drop trigger if exists zz_hub_guard_sideback on public.profiles;
create trigger zz_hub_guard_sideback before update on public.profiles for each row execute function public.hub_guard_sideback();

revoke all on function public.client_side(text), public.review_inhouse_on(text) from public, anon;
grant execute on function public.client_side(text), public.review_inhouse_on(text) to authenticated, service_role;
