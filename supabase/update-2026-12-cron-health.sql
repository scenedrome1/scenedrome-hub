-- Scheduler health (18 Dec 2026). Safe to run more than once.
-- 1) hub-tasks-cron needs more than pg_net's default 5 s (cold start + queries): most runs were being cut off. Allow 30 s.
select cron.alter_job(
  (select jobid from cron.job where jobname = 'hub-tasks-cron'),
  command := $cmd$
  select net.http_post(
    url := 'https://oaeultdysisztqogbtak.supabase.co/functions/v1/hub-tasks-cron',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',(select data->>'v' from public.push_config where id = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000);
$cmd$);

-- 2) the scheduler keeps one history row per run (about 1,500 a day with the every-minute alerts job): keep 3 days
select cron.unschedule('cron-history-keep-3-days') where exists (select 1 from cron.job where jobname = 'cron-history-keep-3-days');
select cron.schedule('cron-history-keep-3-days', '29 1 * * *', $$delete from cron.job_run_details where end_time < now() - interval '3 days'$$);

-- 3) pin the search path of the updated_at trigger (Supabase security advisor warning)
alter function public.hub_touch() set search_path = pg_catalog;
