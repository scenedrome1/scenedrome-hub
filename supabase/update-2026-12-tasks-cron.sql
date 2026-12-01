-- SCENEDROME Hub · update: task reminders and the urgent-email fallback run on a schedule
-- 1) Deploy the Edge Function "hub-tasks-cron" (Verify JWT OFF). 2) Set its secrets: CRON_SECRET (any long random text),
--    and optionally RESEND_API_KEY and MAIL_FROM. 3) Replace PUT-THE-SAME-SECRET-HERE below, then run once in SQL Editor.
create extension if not exists pg_cron;
create extension if not exists pg_net;
grant select on public.tasks, public.projects, public.profiles to service_role;
grant select, insert, update on public.notifications to service_role;
select cron.unschedule('hub-tasks-cron') where exists (select 1 from cron.job where jobname = 'hub-tasks-cron');
select cron.schedule('hub-tasks-cron', '*/15 * * * *', $$
  select net.http_post(
    url := 'https://oaeultdysisztqogbtak.supabase.co/functions/v1/hub-tasks-cron',
    headers := '{"Content-Type":"application/json","x-cron-secret":"PUT-THE-SAME-SECRET-HERE"}'::jsonb,
    body := '{}'::jsonb);
$$);
