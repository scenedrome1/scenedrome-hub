-- Hub files on OneDrive: posters, avatars, the brand image and chat/project attachments keep their bytes in OneDrive.
-- This table holds one small row per file; it is read and written only by the hub-media function (service role).
-- Run once in the Supabase SQL editor.
create table if not exists public.media_assets (
  id text primary key,
  item_id text not null unique,
  name text not null,
  mime text not null default '',
  size bigint not null default 0,
  scope text not null check (scope in ('project','dm','all','public')),
  ref text,
  kind text not null default 'file',
  "by" text,
  ts bigint
);
create index if not exists media_assets_ref on public.media_assets (scope, ref);
alter table public.media_assets enable row level security;
revoke all on public.media_assets from anon, authenticated;
grant select, insert, update, delete on public.media_assets to service_role;

-- Safety copy of every image the move takes out of a database row (kept until the owner confirms the move, then dropped).
create table if not exists public.hub_assets_backup (
  id text primary key,
  tbl text not null,
  row_id text not null,
  field text not null,
  value text not null,
  ts bigint
);
alter table public.hub_assets_backup enable row level security;
revoke all on public.hub_assets_backup from anon, authenticated;
grant select, insert, update, delete on public.hub_assets_backup to service_role;
