-- Undo step 2 only: clients read the facing staff rows directly again, notification rule as before.
drop policy if exists hub_select on public.profiles;
create policy hub_select on public.profiles for select using (id = auth.uid() or public.is_staff() or (role not in ('client','partner') and public.client_sees_staff(id::text)));
drop policy if exists hub_fix01_recipient on public.notifications;
create policy hub_fix01_recipient on public.notifications as restrictive for insert
  with check (exists (select 1 from public.profiles p where p.id::text = notifications.to_user) and length(coalesce(data->>'text', '')) <= 4000);
