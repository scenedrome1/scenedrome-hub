-- SCENEDROME Hub helper (guide-only assistant). Run once in Supabase → SQL Editor. Safe to re-run.
-- Off until the owner switches it on in Settings → Studio helper.

create table if not exists public.hub_helper (
  id int primary key default 1 check (id = 1),
  enabled boolean not null default false,
  off_users text[] not null default '{}',
  per_day int not null default 20 check (per_day between 0 and 500),
  cap_usd numeric not null default 5 check (cap_usd between 0 and 100),
  updated_at timestamptz not null default now()
);
insert into public.hub_helper (id) values (1) on conflict do nothing;

create table if not exists public.hub_helper_use (
  user_id uuid not null,
  day date not null default current_date,
  n int not null default 0,
  tokens_in bigint not null default 0,
  tokens_out bigint not null default 0,
  primary key (user_id, day)
);

alter table public.hub_helper enable row level security;
alter table public.hub_helper_use enable row level security;

drop policy if exists hub_helper_read on public.hub_helper;
create policy hub_helper_read on public.hub_helper for select to authenticated using (public.is_staff());
drop policy if exists hub_helper_write on public.hub_helper;
create policy hub_helper_write on public.hub_helper for update to authenticated using (public.is_owner()) with check (public.is_owner());
-- hub_helper_use has no policies: only the server function (service role) reads or writes it.

-- one question, counted atomically; false when today's limit is used up
create or replace function public.hub_helper_take(p_user uuid, p_limit int) returns boolean
language plpgsql security definer set search_path = public as $$
declare c int;
begin
  if p_limit <= 0 then return false; end if;
  insert into hub_helper_use (user_id, day, n) values (p_user, current_date, 1)
  on conflict (user_id, day) do update set n = hub_helper_use.n + 1 where hub_helper_use.n < p_limit
  returning n into c;
  return c is not null;
end $$;

create or replace function public.hub_helper_spent(p_user uuid, p_in bigint, p_out bigint) returns void
language sql security definer set search_path = public as $$
  update hub_helper_use set tokens_in = tokens_in + p_in, tokens_out = tokens_out + p_out
  where user_id = p_user and day = current_date $$;

revoke all on function public.hub_helper_take(uuid, int) from public, anon, authenticated;
revoke all on function public.hub_helper_spent(uuid, bigint, bigint) from public, anon, authenticated;
grant execute on function public.hub_helper_take(uuid, int) to service_role;
grant execute on function public.hub_helper_spent(uuid, bigint, bigint) to service_role;
