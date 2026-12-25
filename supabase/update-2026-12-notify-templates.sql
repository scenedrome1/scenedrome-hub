-- SCENEDROME Hub · notification filter: let the real alerts through instead of "X sent you an update"
-- Run once in Supabase -> SQL Editor. Safe to run again. Changes only two functions, no data.
-- Why: hub_notify_clean() turns any text that hub_notify_templates() does not list into "Name sent you an update on Project".
-- Overdue/due reminders, "Day16 added", "edited EP07", "merged Sc01 to Sc02", new versions, likes, calendar moves and
-- "review for A, B" were all being masked. Also keeps the task id (k) in the link so a reminder opens its own task.
do $m$
declare d text; add_rows text;
begin
  d := pg_get_functiondef('public.hub_notify_templates'::regproc);
  if position('is [0-9]{1,4} days? overdue' in d) = 0 then
    add_rows := $r$  -- task reminders, project activity, calendar (added Dec 2026)
  ('staff', '(🔴 Urgent · )?"{t}" is [0-9]{1,4} days? overdue'),
  ('staff', '(🔴 Urgent · )?"{t}" is due (today|within [0-9]{1,4} hours?|in under [0-9]{1,4} hours?)'),
  ('staff', '(🔴 Urgent · )?Daily digest: "{t}" is [0-9]{1,4} days? overdue'),
  ('staff', '{me} {t} added — {p}'),
  ('staff', '{me} (edited|deleted) {t} — {p}'),
  ('staff', '{me} merged {t} to {t} {ep} — {p}'),
  ('staff', '{me} new version · {t} — {p}'),
  ('staff', '{me} liked “{t}” · {p}'),
  ('staff', 'New review for {t}: {t} — {p}'),
  ('staff', '{me} - {p}: {l}'),
  ('staff', 'Reminder - {p}: {l}'),
$r$;
    d := replace(d, '  -- client (or their company) talking to the studio', add_rows || E'  -- client (or their company) talking to the studio');
    execute d;
  end if;
  d := pg_get_functiondef('public.hub_notify_clean'::regproc);
  if position('''ch'', ''k''' in d) = 0 then
    d := replace(d, '''ch'')', '''ch'', ''k'')');
    execute d;
  end if;
end $m$;
