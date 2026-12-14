-- Security hardening, step 2. Apply only AFTER the app that calls client_staff() is live.
-- The notification rule looked the recipient up through the caller's own view of profiles. Keep its answer exactly
-- as it is today, without depending on what the caller can read after this step.
create or replace function public.hub_can_notify(uid text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p where p.id::text = uid
    and (p.id = auth.uid() or public.is_staff() or (p.role not in ('client','partner') and public.client_sees_staff(uid)))) $$;
revoke execute on function public.hub_can_notify(text) from public, anon;
grant execute on function public.hub_can_notify(text) to authenticated, service_role;
drop policy if exists hub_fix01_recipient on public.notifications;
create policy hub_fix01_recipient on public.notifications as restrictive for insert
  with check (public.hub_can_notify(to_user) and length(coalesce(data->>'text', '')) <= 4000);

-- Clients stop reading whole staff records; they keep their own row and get the safe fields from client_staff().
drop policy if exists hub_select on public.profiles;
create policy hub_select on public.profiles for select using (id = auth.uid() or public.is_staff());
