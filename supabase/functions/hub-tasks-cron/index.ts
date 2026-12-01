// @ts-nocheck
// SCENEDROME Hub · task reminders that run without anyone having the hub open (Edge Function "hub-tasks-cron")
// Called every 15 minutes by pg_cron (see update-2026-12-tasks-cron.sql). Deploy with "Verify JWT" OFF; it needs the
// x-cron-secret header (a random secret the database generates, in push_config). Optional secrets: RESEND_API_KEY + MAIL_FROM for the email fallback.
// Rules (same as the hub): 24h before due, due day, daily while overdue, producer at 2 days, owner/GM at 4 days,
// hourly approval-queue reminders to owner/GM, quiet hours 22:00-08:00 Cairo except overdue High, and an email for a
// High task notification not read within 2 hours. Every reminder has a fixed id, so it is never sent twice.
import { createClient } from 'npm:@supabase/supabase-js@2';
const H = 3600e3, D = 24 * H;
const sb = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));
const cairoHour = () => +new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Africa/Cairo' }).format(new Date());

Deno.serve(async (req) => {
  const { data: cfg } = await sb.from('push_config').select('data').eq('id', 'cron_secret').maybeSingle();
  const want = cfg && cfg.data && cfg.data.v;
  if (!want || req.headers.get('x-cron-secret') !== want) return new Response('no', { status: 401 });
  const now = Date.now(), hr = cairoHour(), quiet = hr >= 22 || hr < 8;
  const { data: tasks } = await sb.from('tasks').select('id,project_id,assignee,data');
  const { data: projects } = await sb.from('projects').select('id,producer');
  const { data: profs } = await sb.from('profiles').select('id,email,role,job,data,suspended');
  const prod = Object.fromEntries((projects || []).map(p => [p.id, p.producer]));
  const top = (profs || []).filter(u => !u.suspended && (u.role === 'owner' || u.job === 'genmgr')).map(u => u.id);
  const rows = [];
  const add = (task, key, to, text, link) => {
    for (const id of new Set([].concat(to).filter(Boolean))) {
      const nid = `rem_${task.id}_${key}_${id}`.slice(0, 120);
      rows.push({ id: nid, to_user: id, data: { id: nid, to: id, text: (task.data.prio === 'high' ? '🔴 Urgent · ' : '') + text, link: { v: 'project', p: task.project_id, tab: 'tasks' }, ts: now, read: false } });
    }
  };
  for (const t of tasks || []) {
    const d = t.data || {};
    if (d.closed || d.cancelled || d.status === 'done') continue;
    const ap = d.appr && d.appr.state;
    if (ap === 'pending') {
      const h = Math.floor((now - d.appr.at) / H);
      if (h >= 1 && !quiet) add(t, 'ap' + h, top, `"${d.title}" has waited ${h} hour${h > 1 ? 's' : ''} for approval`);
      continue;
    }
    if (ap === 'rejected' || !t.assignee) continue;
    const who = [t.assignee, ...(d.assignees || [])], dd = Math.floor((now - d.due) / D), hi = d.prio === 'high';
    if (now < d.due && d.due - now <= D && !quiet) add(t, 'd1', who, `"${d.title}" is due within 24 hours`);
    else if (now >= d.due - 12 * H && now < d.due && !quiet) add(t, 'due', who, `"${d.title}" is due today`);
    else if (now >= d.due && (!quiet || hi)) {
      add(t, 'ov' + dd, who, `"${d.title}" is ${dd + 1} day${dd ? 's' : ''} overdue`);
      if (dd >= 2) add(t, 'esc2', prod[t.project_id], `"${d.title}" is 2 days overdue`);
      if (dd >= 4) add(t, 'esc4' + dd, top, `Daily digest: "${d.title}" is ${dd + 1} days overdue`);
    }
  }
  if (rows.length) await sb.from('notifications').upsert(rows, { onConflict: 'id', ignoreDuplicates: true });

  // email fallback: Urgent notification still unread after 2 hours
  let mailed = 0;
  const key = Deno.env.get('RESEND_API_KEY');
  if (key) {
    const since = new Date(now - 48 * H).toISOString();
    const { data: ns } = await sb.from('notifications').select('id,to_user,data,created_at').gte('created_at', since);
    for (const n of ns || []) {
      const d = n.data || {};
      if (d.read || d.emailed || !String(d.text || '').startsWith('🔴') || now - new Date(n.created_at).getTime() < 2 * H) continue;
      const u = (profs || []).find(p => p.id === n.to_user); if (!u || !u.email) continue;
      const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: Deno.env.get('MAIL_FROM') || 'SCENEDROME Hub <hub@scenedrome.com>', to: [u.email], subject: 'Urgent task waiting on you', text: d.text + '\n\nOpen the Hub: https://hub.scenedrome.com/' }) });
      if (r.ok) { await sb.from('notifications').update({ data: { ...d, emailed: now } }).eq('id', n.id); mailed++; }
    }
  }
  return new Response(JSON.stringify({ reminders: rows.length, emailed: mailed }), { headers: { 'Content-Type': 'application/json' } });
});
