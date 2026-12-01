-- SCENEDROME Hub · update: task reminders and the urgent-email fallback run on a schedule (already applied)
-- Deploy the Edge Function "hub-tasks-cron" (Verify JWT OFF), then run this once. Nothing to type: the database makes its own secret.
create extension if not exists pg_cron;
create extension if not exists pg_net;
insert into public.push_config (id, data)
values ('cron_secret', jsonb_build_object('v', replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','')))
on conflict (id) do nothing;
grant select on public.tasks, public.projects, public.profiles to service_role;
grant select, insert, update on public.notifications to service_role;
select cron.unschedule('hub-tasks-cron') where exists (select 1 from cron.job where jobname = 'hub-tasks-cron');
select cron.schedule('hub-tasks-cron', '*/15 * * * *', $$
  select net.http_post(
    url := 'https://oaeultdysisztqogbtak.supabase.co/functions/v1/hub-tasks-cron',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',(select data->>'v' from public.push_config where id = 'cron_secret')),
    body := '{}'::jsonb);
$$);

-- Reminder timing the owner edits in the Hub (Settings -> Task reminders) lives in settings row 'brand'; the function reads it.
grant select on public.settings to service_role;
