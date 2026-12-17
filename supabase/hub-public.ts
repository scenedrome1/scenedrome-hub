// SCENEDROME Hub · Edge Function "hub-public" — sign in with a username, and sign up with an invite code.
// Deploy with Verify JWT OFF (people are not signed in yet). Never returns an email address.
import { createClient } from "npm:@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const firstKey = (name: string) => { try { const o = JSON.parse(Deno.env.get(name) ?? "{}"); return o.default ?? Object.values(o)[0]; } catch { return undefined; } };
const hits = new Map<string, number[]>();
const limited = (k: string, max: number, ms = 600000) => { const now = Date.now(); const a = (hits.get(k) ?? []).filter((t) => now - t < ms); if (a.length <= max) a.push(now); if (hits.size > 5000) hits.clear(); hits.set(k, a); return a.length > max; };
const clean = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const uclean = (v: string) => v.toLowerCase().replace(/[^\p{L}\p{N}._]/gu, "").slice(0, 24);
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((x) => x.toString(16).padStart(2, "0")).join("");
// every refused sign-in takes at least this long, so timing does not show whether the username exists
const FAIL_MS = 900;
const pause = (since: number) => new Promise((r) => setTimeout(r, Math.max(0, since + FAIL_MS - Date.now()) + Math.random() * 150));
// Attempt counter kept in the database (hub_rate_hit, update-2026-12-rate-limit-push.sql) so it survives restarts and is shared by
// all instances. The in-memory counter always runs too, and is the only one if the SQL has not been applied.
// deno-lint-ignore no-explicit-any
const over = async (admin: any, k: string, max: number, windowS = 600) => {
  const local = limited(k, max, windowS * 1000);
  try {
    const { data, error } = await admin.rpc("hub_rate_hit", { p_key: await sha(k), p_max: max, p_window: windowS });
    if (!error && typeof data === "boolean") return !data;
    console.error("hub-public rate store unavailable", error?.message);
  } catch (e) { console.error("hub-public rate store unavailable", e); }
  return local;
};
// a sign-in that succeeded is taken off the address count again, so people sharing one office address are not locked out
// deno-lint-ignore no-explicit-any
const forget = async (admin: any, k: string) => {
  hits.get(k)?.pop();
  try { await admin.rpc("hub_rate_forget", { p_key: await sha(k) }); } catch (e) { console.error("hub-public rate store unavailable", e); }
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? firstKey("SUPABASE_SECRET_KEYS"), { auth: { persistSession: false } });
    const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? firstKey("SUPABASE_PUBLISHABLE_KEYS") ?? req.headers.get("apikey") ?? "";
    const ip = (req.headers.get("cf-connecting-ip") ?? "").trim() || (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "?";
    const b = await req.json().catch(() => null);
    if (!b || typeof b !== "object") return json({ error: "Unknown action" }, 400);

    if (b.action === "login") {
      const uname = uclean(clean(b.username, 40));
      const started = Date.now();
      const bad = async () => { await pause(started); return json({ error: "Username or password doesn’t match" }, 401); };
      if (!uname || !b.password) return bad();
      if (await over(admin, "l:" + ip, 12) || await over(admin, "lu:" + uname, 8)) return json({ error: "Too many tries — wait a few minutes" }, 429);
      const esc = uname.replace(/[\\%_]/g, (c) => "\\" + c);
      const { data: rows } = await admin.from("profiles").select("email, suspended").filter("data->>username", "ilike", esc).limit(2);
      const row = rows && rows.length === 1 ? rows[0] : null;
      if (!row || row.suspended) return bad();
      const c = createClient(url, anon, { auth: { persistSession: false } });
      const { data, error } = await c.auth.signInWithPassword({ email: row.email, password: String(b.password) });
      if (error || !data.session) return bad();
      await forget(admin, "l:" + ip);
      return json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
    }

    if (b.action === "signup") {
      if (await over(admin, "s:" + ip, 6)) return json({ error: "Too many tries — wait a few minutes" }, 429);
      const code = clean(b.code, 20).toUpperCase();
      const name = clean(b.name, 80), email = clean(b.email, 120).toLowerCase(), phone = clean(b.phone, 30), about = clean(b.about, 200);
      const password = String(b.password ?? "");
      if (!/^[A-Z0-9-]{6,20}$/.test(code)) return json({ error: "That invite code isn’t valid or was already used" }, 400);
      if (name.length < 2) return json({ error: "Please add your full name" }, 400);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "That email doesn’t look right" }, 400);
      if (password.length < 8) return json({ error: "Password needs at least 8 characters" }, 400);
      // one invite code cannot be used to test many email addresses
      if (await over(admin, "sc:" + code, 5, 3600)) return json({ error: "Too many tries — wait a few minutes" }, 429);
      const now = new Date().toISOString();
      const { data: claimed } = await admin.from("invites").update({ used_at: now }).eq("code", code).is("used_at", null).is("revoked_at", null).or(`expires_at.is.null,expires_at.gt.${now}`).select("code").maybeSingle();
      if (!claimed) return json({ error: "That invite code isn’t valid or was already used" }, 400);
      const release = () => admin.from("invites").update({ used_at: null, used_by: null }).eq("code", code);
      const { data: cu, error: e1 } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (e1) {
        await release(); console.error("hub-public signup", e1.message);
        return json({ error: /password/i.test(e1.message) ? "Please choose a stronger password" : "Couldn’t create an account with these details — if you already have one, sign in instead" }, 400);
      }
      const base = uclean(name.split(" ")[0]) || "user";
      let uname = base;
      for (let n = 2; n < 200; n++) {
        const { data: t } = await admin.from("profiles").select("id").filter("data->>username", "ilike", uname.replace(/[\\%_]/g, (c) => "\\" + c)).limit(1);
        if (!t || !t.length) break;
        uname = base + n;
      }
      const data = { name, phone, about, username: uname, pending: true, signedUp: Date.now(), invite: code, title: "None", dept: "Unassigned", joined: now.slice(0, 10), lang: "English", status: "available", photo: null, kudos: 0, headline: "", bio: "", skills: [], tools: [], cover: 0, leave: 21, overtime: 0, perf: 0, salary: 0 };
      const { error: e2 } = await admin.from("profiles").insert({ id: cu.user.id, email, role: "artist", job: "none", access: {}, suspended: false, data });
      if (e2) { await admin.auth.admin.deleteUser(cu.user.id); await release(); console.error("hub-public profile", e2.message); return json({ error: "Couldn’t create your account — please try again" }, 400); }
      await admin.from("invites").update({ used_by: cu.user.id }).eq("code", code);
      return json({ ok: true });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) { console.error("hub-public", e); return json({ error: "Something went wrong — please try again" }, 500); }
});
