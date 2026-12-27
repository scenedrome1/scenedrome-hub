-- Audit trail: every notification insert is logged with the real signed-in account (auth.uid()),
-- whether it came from a client or the server (system), the sender it claimed, and the device.
create table if not exists public.hub_audit (
  id bigserial primary key, at timestamptz not null default now(), kind text not null, actor uuid,
  origin text not null, ref text, to_user text, claimed_by text, text text, device text);
alter table public.hub_audit enable row level security;
create index if not exists hub_audit_at on public.hub_audit(at desc);
create or replace function public.hub_audit_notification() returns trigger
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); hdr text;
begin
  begin hdr := current_setting('request.headers', true)::json->>'user-agent'; exception when others then hdr := null; end;
  insert into public.hub_audit(kind, actor, origin, ref, to_user, claimed_by, text, device)
  values ('notification', uid, case when uid is null then 'system' else 'client' end, NEW.id, NEW.to_user, NEW.data->>'by', left(NEW.data->>'text', 200), left(hdr, 160));
  return NEW;
end $$;
drop trigger if exists hub_audit_notification on public.notifications;
create trigger hub_audit_notification after insert on public.notifications for each row execute function public.hub_audit_notification();
select cron.schedule('hub-audit-clean', '15 3 * * *', $c$delete from public.hub_audit where at < now() - interval '30 days'$c$);
