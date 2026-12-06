-- Review analytics: one row per watch session (who, which video, how long, from where)
create table if not exists public.review_views (
  id text primary key,
  project_id text not null,
  group_id text,
  file_id text not null,
  name text,
  user_id uuid not null default auth.uid(),
  started timestamptz not null default now(),
  seconds int not null default 0,
  duration int,
  country text,
  city text,
  device text,
  heat jsonb
);
alter table public.review_views add column if not exists heat jsonb;
create index if not exists review_views_proj on public.review_views (project_id, started desc);
create index if not exists review_views_user on public.review_views (user_id, started desc);
alter table public.review_views enable row level security;

-- place of viewing from the request's own geo headers (approximate; the IP address itself is never stored)
create or replace function public.review_views_geo() returns trigger language plpgsql security definer set search_path = public as $$
declare h json;
begin
  begin h := current_setting('request.headers', true)::json; exception when others then h := null; end;
  if h is not null then
    if new.country is null then new.country := nullif(upper(h->>'cf-ipcountry'), ''); end if;
    if new.city is null then new.city := nullif(h->>'cf-ipcity', ''); end if;
  end if;
  return new;
end $$;
drop trigger if exists review_views_geo on public.review_views;
create trigger review_views_geo before insert on public.review_views for each row execute function public.review_views_geo();

drop policy if exists rv_insert on public.review_views;
create policy rv_insert on public.review_views for insert to authenticated with check (user_id = auth.uid());
drop policy if exists rv_update on public.review_views;
create policy rv_update on public.review_views for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
-- owner, managers and the project's producer read everything; everyone else only their own rows
drop policy if exists rv_select on public.review_views;
create policy rv_select on public.review_views for select to authenticated using (user_id = auth.uid() or public.is_owner() or public.media_mgr(project_id));
grant select, insert, update on public.review_views to authenticated;
