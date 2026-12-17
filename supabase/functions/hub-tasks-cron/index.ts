// @ts-nocheck
// SCENEDROME Hub · task reminders that run without anyone having the hub open (Edge Function "hub-tasks-cron")
// Called every 15 minutes by pg_cron (see update-2026-12-tasks-cron.sql; the call's timeout is set in update-2026-12-cron-health.sql). Deploy with "Verify JWT" OFF; it needs the
// x-cron-secret header (a random secret the database generates, in push_config). Optional secrets: RESEND_API_KEY + MAIL_FROM for the email fallback.
// Rules (same as the hub). All timings are set by the owner in the Hub (Settings -> Task reminders, saved in settings row 'brand' as tkTiming);
// the values below are the defaults. Every reminder has a fixed id, so it is never sent twice.
import { createClient } from 'npm:@supabase/supabase-js@2';
const H = 3600e3, D = 24 * H;
const sb = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));
const cairoHour = () => (+new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Africa/Cairo' }).format(new Date())) % 24;
const T0 = { quiet: 1, qFrom: 22, qTo: 8, dueH: 24, todayH: 12, overdue: 1, highQuiet: 1, prodD: 2, topD: 4, apprH: 1, mailH: 2 };
const pl = (n, w) => n + ' ' + w + (n > 1 ? 's' : '');

Deno.serve(async (req) => {
  const { data: cfg } = await sb.from('push_config').select('data').eq('id', 'cron_secret').maybeSingle();
  const want = cfg && cfg.data && cfg.data.v;
  if (!want || req.headers.get('x-cron-secret') !== want) return new Response('no', { status: 401 });
  const { data: br } = await sb.from('settings').select('data').eq('id', 'brand').maybeSingle();
  const c = Object.assign({}, T0, (br && br.data && br.data.tkTiming) || {});
  const now = Date.now(), hr = cairoHour(), a = +c.qFrom, b = +c.qTo;
  const quiet = !!+c.quiet && a !== b && (a > b ? (hr >= a || hr < b) : (hr >= a && hr < b));
  const [{ data: tasks }, { data: projects }, { data: profs }] = await Promise.all([
    sb.from('tasks').select('id,project_id,assignee,data'),
    sb.from('projects').select('id,producer,data'),
    sb.from('profiles').select('id,email,role,job,suspended'),
  ]);
  const prod = Object.fromEntries((projects || []).map(p => [p.id, [p.producer, p.data?.cproducer].filter(Boolean)]));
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
      const n = Math.max(0, +c.apprH), k = n ? Math.floor((now - d.appr.at) / (n * H)) : 0;
      if (k >= 1 && !quiet) add(t, n === 1 ? 'ap' + k : 'ap' + n + 'x' + k, top, `"${d.title}" has waited ${pl(k * n, 'hour')} for approval`);
      continue;
    }
    if (ap === 'rejected' || !t.assignee) continue;
    const who = [t.assignee, ...(d.assignees || [])], dd = Math.floor((now - d.due) / D), hi = d.prio === 'high';
    if (+c.dueH && now < d.due && d.due - now <= c.dueH * H && !quiet) add(t, 'd1', who, `"${d.title}" is due within ${pl(+c.dueH, 'hour')}`);
    else if (+c.todayH && now >= d.due - c.todayH * H && now < d.due && !quiet) add(t, 'due', who, +c.todayH === 12 ? `"${d.title}" is due today` : `"${d.title}" is due in under ${pl(+c.todayH, 'hour')}`);
    else if (now >= d.due && (!quiet || (hi && +c.highQuiet))) {
      if (+c.overdue) add(t, 'ov' + dd, who, `"${d.title}" is ${dd + 1} day${dd ? 's' : ''} overdue`);
      if (+c.prodD && dd >= +c.prodD) add(t, 'escp', prod[t.project_id], `"${d.title}" is ${pl(+c.prodD, 'day')} overdue`);
      if (+c.topD && dd >= +c.topD) add(t, 'esc4' + dd, top, `Daily digest: "${d.title}" is ${dd + 1} days overdue`);
    }
  }
  if (rows.length) await sb.from('notifications').upsert(rows, { onConflict: 'id', ignoreDuplicates: true });

  // email fallback: Urgent notification still unread after 2 hours
  let mailed = 0;
  const rawKey = (Deno.env.get('RESEND_API_KEY') || '').trim();
  const key = /^re_[A-Za-z0-9_]{10,}$/.test(rawKey) ? rawKey : '';
  const keyState = !rawKey ? 'none' : key ? 'ok' : 'bad format';
  if (key && +c.mailH) try {
    const since = new Date(now - 48 * H).toISOString();
    const { data: ns } = await sb.from('notifications').select('id,to_user,data,created_at').gte('created_at', since);
    for (const n of ns || []) {
      const d = n.data || {};
      if (d.read || d.emailed || !String(d.text || '').startsWith('🔴') || now - new Date(n.created_at).getTime() < c.mailH * H) continue;
      const u = (profs || []).find(p => p.id === n.to_user); if (!u || !u.email) continue;
      const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: Deno.env.get('MAIL_FROM') || 'SCENEDROME Hub <hub@scenedrome.com>', to: [u.email], subject: 'Urgent task waiting on you', text: d.text + '\n\nOpen the Hub: https://hub.scenedrome.com/' }) });
      if (r.ok) { await sb.from('notifications').update({ data: { ...d, emailed: now } }).eq('id', n.id); mailed++; }
    }
  } catch (e) { console.log('mail error', String(e)); }
  return new Response(JSON.stringify({ reminders: rows.length, emailed: mailed, mailKey: keyState }), { headers: { 'Content-Type': 'application/json' } });
});
