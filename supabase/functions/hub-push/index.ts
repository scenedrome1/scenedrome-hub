// @ts-nocheck
// SCENEDROME Hub · push notifications (Supabase Edge Function "hub-push")
// GET  ?key=1      → the public key phones use to subscribe (keys are created once and kept in the database)
// POST {id}        → called by the database when a notification is created; sends it to that person's phones
// Deploy with "Verify JWT" OFF. It only ever re-sends notifications that already exist, once each.
// With update-2026-12-rate-limit-push.sql applied, POST also needs the x-hub-push-secret header the database trigger sends.
import { createClient } from 'npm:@supabase/supabase-js@2';
// Web Push (RFC 8291 aes128gcm + RFC 8292 VAPID) using only Web Crypto.
const te = new TextEncoder();
const b64u = (buf) => { const b = new Uint8Array(buf); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const ub64u = (s) => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
const cat = (...a) => { const n = a.reduce((x, y) => x + y.length, 0); const o = new Uint8Array(n); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
async function hmac(key, data) { const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return new Uint8Array(await crypto.subtle.sign('HMAC', k, data)); }

async function generateVapid() {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  return { publicKey: b64u(pub), jwk: { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d } };
}

async function vapidHeader(endpoint, vapid, subject) {
  const aud = new URL(endpoint).origin;
  const head = b64u(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(te.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })));
  const key = await crypto.subtle.importKey('jwk', { ...vapid.jwk, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(head + '.' + body));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${vapid.publicKey}`;
}

async function encrypt(sub, payload) {
  const uaPub = ub64u(sub.keys.p256dh), auth = ub64u(sub.keys.auth);
  const as = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, as.privateKey, 256));
  const prkKey = await hmac(auth, shared);
  const ikm = await hmac(prkKey, cat(te.encode('WebPush: info\0'), uaPub, asPub, new Uint8Array([1])));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(te.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, cat(te.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const k = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, k, cat(payload, new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]);
  return cat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}

// only real browser push services may be contacted: the endpoint is stored by the user, so it is untrusted
const PUSH_HOSTS = ['fcm.googleapis.com', 'android.googleapis.com'];
const PUSH_SUFFIXES = ['.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com'];
function pushUrl(endpoint) {
  try {
    const u = new URL(String(endpoint));
    if (u.protocol !== 'https:' || u.port || u.username || u.password) return null;
    return PUSH_HOSTS.includes(u.hostname) || PUSH_SUFFIXES.some((x) => u.hostname.endsWith(x)) ? u.href : null;
  } catch { return null; }
}

async function sendPush(sub, payloadObj, vapid, subject) {
  const endpoint = pushUrl(sub?.endpoint);
  if (!endpoint) throw new Error('endpoint is not a known push service');
  const body = await encrypt(sub, te.encode(JSON.stringify(payloadObj)));
  const res = await fetch(endpoint, { method: 'POST', body, redirect: 'manual', signal: AbortSignal.timeout(10000), headers: {
    'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high',
    Authorization: await vapidHeader(endpoint, vapid, subject) } });
  return res;
}

const firstKey = (name) => { try { const o = JSON.parse(Deno.env.get(name) ?? '{}'); return o.default ?? Object.values(o)[0]; } catch { return undefined; } };
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? firstKey('SUPABASE_SECRET_KEYS');
const sb = createClient(Deno.env.get('SUPABASE_URL'), SERVICE_KEY, { auth: { persistSession: false } });
const SUBJECT = Deno.env.get('PUSH_CONTACT') || 'mailto:hub@scenedrome.com';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

async function vapid() {
  const { data, error } = await sb.from('push_config').select('data').eq('id', 'vapid').maybeSingle();
  if (error) throw new Error('read keys: ' + error.message);
  if (data) return data.data;
  const k = await generateVapid();
  const { error: e2 } = await sb.from('push_config').insert({ id: 'vapid', data: k });
  if (e2 && e2.code !== '23505') throw new Error('save keys: ' + e2.message);
  const { data: again, error: e3 } = await sb.from('push_config').select('data').eq('id', 'vapid').single();
  if (e3) throw new Error('reload keys: ' + e3.message);
  return again.data;
}

const MAX_AGE_MS = 15 * 60000;   // only freshly created notifications are pushed
const PER_MINUTE = 30;           // pushes per recipient per minute
const MAX_DEVICES = 25;          // newest subscriptions per person

const sameSecret = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
// The shared secret lives in push_config (service role only) and is created by update-2026-12-rate-limit-push.sql.
// No row = the SQL has not been applied yet: behave as before. A failed read refuses the call.
async function callerAllowed(req) {
  const { data, error } = await sb.from('push_config').select('data').eq('id', 'trigger').maybeSingle();
  if (error) throw new Error('read trigger secret: ' + error.message);
  if (!data) return true;
  const want = String(data.data?.secret ?? '');
  return !!want && sameSecret(req.headers.get('x-hub-push-secret') ?? '', want);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    if (req.method === 'GET') return json({ publicKey: (await vapid()).publicKey });
    if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
    if (!(await callerAllowed(req))) return json({ error: 'forbidden' }, 403);
    const { id } = await req.json().catch(() => ({})) ?? {};
    if (typeof id !== 'string' || !/^[A-Za-z0-9_.:-]{1,80}$/.test(id)) return json({ error: 'id required' }, 400);
    // claim the notification once, so it is never pushed twice
    const { data: n } = await sb.from('notifications').update({ pushed_at: new Date().toISOString() }).eq('id', id).is('pushed_at', null).gt('created_at', new Date(Date.now() - MAX_AGE_MS).toISOString()).select('id,to_user,data').maybeSingle();
    if (!n) return json({ skipped: true });
    const { count: recent } = await sb.from('notifications').select('id', { count: 'exact', head: true }).eq('to_user', n.to_user).not('pushed_at', 'is', null).gt('created_at', new Date(Date.now() - 60000).toISOString());
    if ((recent || 0) > PER_MINUTE) { console.warn('push rate limit for recipient', n.to_user); return json({ sent: 0 }); }
    const { data: subs } = await sb.from('push_subs').select('id,data').eq('user_id', n.to_user).order('created_at', { ascending: false }).limit(MAX_DEVICES);
    if (!subs || !subs.length) return json({ sent: 0 });
    const { count } = await sb.from('notifications').select('id', { count: 'exact', head: true }).eq('to_user', n.to_user).eq('data->>read', 'false');
    const brand = (await sb.from('settings').select('data').eq('id', 'brand').maybeSingle()).data?.data || {};
    // name the sender (data.by is stamped by the database), so free text never looks like a system message
    let from = '';
    const by = String(n.data?.by || '');
    if (by && by !== n.to_user) {
      const who = (await sb.from('profiles').select('data').eq('id', by).maybeSingle()).data;
      from = String(who?.data?.name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    }
    const payload = { title: (brand.studio || 'SCENEDROME') + ' ' + (brand.hubName || 'Hub') + (from ? ' · from ' + from : ''), body: String(n.data?.text || 'You have a new update').slice(0, 300), link: n.data?.link || null, tag: n.id, badge: count || 1 };
    const keys = await vapid();
    let sent = 0;
    await Promise.all(subs.map(async (s) => {
      try {
        const r = await sendPush(s.data, payload, keys, SUBJECT);
        if (r.status === 404 || r.status === 410) await sb.from('push_subs').delete().eq('id', s.id);
        else if (r.ok) sent++;
        else console.warn('push', r.status, (await r.text()).slice(0, 200));
      } catch (e) { console.warn('push error', e); }
    }));
    return json({ sent });
  } catch (e) { console.error(e); return json({ error: 'push service error' }, 500); }
});
