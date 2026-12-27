// hub-media: OneDrive bridge for the SCENEDROME Hub. Bytes live in OneDrive (signed in as the studio account), metadata in media_* tables.
import { createClient } from "npm:@supabase/supabase-js@2";

const CID = "b95c254b-d55e-4928-a08e-e50c39b3eddb";
const TID = "face857e-b116-4030-a105-25378f844062";
const SCOPE = "offline_access Files.ReadWrite User.Read";
const ROOT = "SCENEDROME HUB Media Storage/Projects Media Preview";
const G = "https://graph.microsoft.com/v1.0";
// warm-instance caches: one Microsoft token and short-lived download links, so a clip does not re-login and re-ask Graph every time it is shown
let TOKC: { at: string; exp: number } | null = null;
const DLC = new Map<string, { url: string; exp: number }>();
const TOK = "https://login.microsoftonline.com/" + TID + "/oauth2/v2.0/token";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
// ---- protected playback (opt-in: set the secret MEDIA_PROXY=1) ----
// Video, audio and images are no longer handed out as raw OneDrive links. The Hub gets a signed link to THIS function instead;
// it streams the bytes inline (no download name, no caching), refuses address-bar / fetch downloads, expires in 30 minutes and
// stops serving a link after about three full plays' worth of data.
// WARNING: with this on, every second of video is streamed THROUGH Supabase and counts as Edge Function egress
// (up to ~3x the file size per link). The Free plan allows 5 GB a month in total, so keep it OFF on the Free plan.
const PROXY = Deno.env.get("MEDIA_PROXY") === "1";
const b64u = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
async function hmac(s: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode("media-stream:" + Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(s))));
}
async function mint(fileId: string, uid: string) {
  const e = Date.now() + 30 * 60000;
  const p = b64u(new TextEncoder().encode(JSON.stringify({ f: fileId, u: uid, e })));
  return { url: Deno.env.get("SUPABASE_URL") + "/functions/v1/hub-media?s=" + p + "." + (await hmac(p)), exp: e };
}
const TH = new Map<string, { url: string; dur: number; exp: number }>();
const isMedia = (m: unknown) => /^(video|audio|image)\//.test(String(m || ""));
const SERVED = new Map<string, number>();
// ---- Hub files on OneDrive (posters, avatars, brand image, chat and project attachments): bytes in OneDrive, one row each in media_assets ----
const AROOT = "SCENEDROME HUB Media Storage/Hub Data";
let LASTIDX = 0;
const form = (o: Record<string, string>) => new URLSearchParams(o).toString();
const enc = (p: string) => p.split("/").map(encodeURIComponent).join("/");
const safe = (s: string) => String(s || "").replace(/[\\/:*?"<>|#%~&{}]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100).replace(/^\.+$/, "") || "file";
const rid = (p: string) => p + crypto.randomUUID().replace(/-/g, "").slice(0, 12);
// messages that are safe to show; every other error is logged and replaced by a generic one
class Shown extends Error {}
const oops = (where: string, detail: unknown, msg: string, s = 500) => { console.error("hub-media", where, detail); return json({ error: msg }, s); };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const me = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const adm = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    // signed playback links (video / audio / image elements) — checked here, before the sign-in check, because a media element cannot send headers
    if (req.method === "GET" || req.method === "HEAD") {
      const raw = new URL(req.url).searchParams.get("s") || "";
      const [p, sig] = raw.split(".");
      if (!PROXY || !p || !sig || sig !== (await hmac(p))) return new Response("forbidden", { status: 403 });
      let t: any = null; try { t = JSON.parse(new TextDecoder().decode(unb64u(p))); } catch { /* bad token */ }
      if (!t?.f || !t?.e) return new Response("forbidden", { status: 403 });
      if (t.e < Date.now()) return new Response("expired", { status: 410 });
      const dest = req.headers.get("sec-fetch-dest") || "";
      if (["document", "empty", "iframe", "embed", "object", "frame"].includes(dest)) return new Response("forbidden", { status: 403 });
      const row = (await adm.from("media_files").select("item_id,mime,size").eq("id", String(t.f)).maybeSingle()).data;
      if (!row || !isMedia(row.mime)) return new Response("not found", { status: 404 });
      const used = SERVED.get(sig) || 0;
      if (used > Math.max(3 * Number(row.size || 0), 50e6)) return new Response("limit", { status: 429 });
      const range = req.headers.get("range");
      const fetchUp = async (fresh: boolean) => {
        let hit = fresh ? undefined : DLC.get(String(row.item_id));
        if (!hit || hit.exp < Date.now() + 120000) {
          const at = await accessToken();
          const r = await gj(at, "/me/drive/items/" + row.item_id + "?select=id,@microsoft.graph.downloadUrl");
          const dl = r.j?.["@microsoft.graph.downloadUrl"];
          if (!dl) return null;
          hit = { url: dl as string, exp: Date.now() + 45 * 60000 }; DLC.set(String(row.item_id), hit);
        }
        return fetch(hit.url, { headers: range ? { Range: range } : {} });
      };
      let up = await fetchUp(false);
      if (up && (up.status === 401 || up.status === 403 || up.status === 404)) up = await fetchUp(true);
      if (!up || !(up.status === 200 || up.status === 206)) return new Response("unavailable", { status: 502 });
      const h = new Headers({ "Content-Type": String(row.mime), "Content-Disposition": "inline", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes", "Cross-Origin-Resource-Policy": "cross-origin" });
      for (const k of ["content-length", "content-range"]) { const v = up.headers.get(k); if (v) h.set(k, v); }
      SERVED.set(sig, used + Number(up.headers.get("content-length") || 0));
      if (SERVED.size > 500) for (const [k] of SERVED) { SERVED.delete(k); if (SERVED.size < 300) break; }
      return new Response(req.method === "HEAD" ? null : up.body, { status: up.status, headers: h });
    }
    // sign-in check, role lookups and the request body all at once (one round trip instead of four)
    const [ud, ow, ih, b, active] = await Promise.all([
      me.auth.getUser().then((r) => r.data),
      me.rpc("is_owner").then((r) => r.data === true, () => false),
      me.rpc("review_inhouse").then((r) => r.data === true, () => false),
      req.json().catch(() => ({})),
      // false only for a suspended, pending or profile-less account; ignored if hub_active() does not exist
      me.rpc("hub_active").then((r) => r.data !== false, () => true),
    ]);
    // signed-out visitors may only fetch links for assets marked public (the login screen background)
    if (String(b.action || "") === "asset_public") {
      const ids = (Array.isArray(b.ids) ? b.ids : []).map(String).slice(0, 10);
      const { data: rows } = ids.length ? await adm.from("media_assets").select("id,item_id").eq("scope", "public").in("id", ids) : { data: [] as any[] };
      const out: Record<string, { url: string; exp: number }> = {};
      let at = "";
      await Promise.all((rows || []).map(async (row: any) => {
        const hit = DLC.get(String(row.item_id));
        if (hit && hit.exp > Date.now() + 300000) { out[row.id] = hit; return; }
        if (!at) at = await accessToken();
        const r = await gj(at, "/me/drive/items/" + row.item_id + "?select=id,@microsoft.graph.downloadUrl");
        const dl = r.j?.["@microsoft.graph.downloadUrl"];
        if (!dl) return;
        const v = { url: dl as string, exp: Date.now() + 45 * 60000 };
        DLC.set(String(row.item_id), v); out[row.id] = v;
      }));
      return json({ urls: out });
    }
    const uid = ud?.user?.id;
    if (!uid) return json({ error: "sign in first" }, 401);
    if (!active) return json({ error: "not allowed" }, 403);
    const isOwner = ow as boolean;
    const inh = ih as boolean;
    const A = String(b.action || "");

    async function accessToken() {
      if (TOKC && TOKC.exp > Date.now() + 120000) return TOKC.at;
      const { data } = await adm.from("media_auth").select("refresh_token").eq("id", 1).maybeSingle();
      if (!data?.refresh_token) throw new Shown("OneDrive is not linked yet");
      const r = await fetch(TOK, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form({ client_id: CID, grant_type: "refresh_token", refresh_token: data.refresh_token, scope: SCOPE }) });
      const t = await r.json();
      if (!t.access_token) { console.error("hub-media token", t.error, t.error_description); throw new Shown("storage sign-in failed — the studio account may need to reconnect it"); }
      if (t.refresh_token) await adm.from("media_auth").update({ refresh_token: t.refresh_token, updated_at: new Date().toISOString() }).eq("id", 1);
      TOKC = { at: t.access_token as string, exp: Date.now() + (Number(t.expires_in) || 3000) * 1000 };
      return t.access_token as string;
    }
    async function gj(at: string, path: string, init: RequestInit = {}) {
      const r = await fetch(G + path, { ...init, headers: { Authorization: "Bearer " + at, "Content-Type": "application/json", ...((init.headers as Record<string, string>) || {}) } });
      const t = await r.text(); let j: any = null; try { j = t ? JSON.parse(t) : null; } catch { /* empty */ }
      return { s: r.status, j };
    }
    const projOf = async (pid: string) => (await me.from("projects").select("id,producer,client,data").eq("id", String(pid || "")).maybeSingle()).data;
    async function ensureProj(pid: string, name: string, at: string) {
      const { data: mp } = await adm.from("media_projects").select("item_id").eq("project_id", pid).maybeSingle();
      if (mp) return mp.item_id as string;
      const fname = safe(name) + " [" + pid.slice(-6) + "]";
      const r = await gj(at, "/me/drive/root:/" + enc(ROOT) + ":/children", { method: "POST", body: JSON.stringify({ name: fname, folder: {}, "@microsoft.graph.conflictBehavior": "fail" }) });
      let id = r.j?.id;
      if (!id) id = (await gj(at, "/me/drive/root:/" + enc(ROOT + "/" + fname))).j?.id;
      if (!id) throw new Shown("could not create the project folder");
      await adm.from("media_projects").upsert({ project_id: pid, item_id: id });
      return id as string;
    }
    // Management check = GM allowance. Only actions that change things need it, so the busy read-only ones (warm, url, urls, thumbs, status, asset_urls …) skip two database round trips.
    const NO_GM = ["warm", "url", "urls", "thumbs", "status", "asset_urls", "asset_put_start", "asset_put_done", "asset_index", "ensure_project", "upload_start", "upload_done", "task_upload_start", "task_upload_done", "task_url", "mf_sync_list", "mf_sync_put", "mf_sync_delete"];
    const isGM = NO_GM.includes(A) ? false
      : (await me.rpc("is_general_manager")).data === true
        || (await adm.from("profiles").select("role").eq("id", uid).maybeSingle()).data?.role === "manager";
    const isMgr = (p: any) => isOwner || isGM || (p && [p.producer, p.data?.cproducer].includes(uid));
    const canEdit = (_row: any, p: any) => isMgr(p);

    // ---- Hub files on OneDrive ----
    if (A.startsWith("asset_")) {
      const BADEXT = /\.(exe|bat|cmd|msi|sh|app|dmg|js|vbs|scr|jar)$/i;
      const SCOPES = ["project", "dm", "all", "public"];
      // who may use a file: public/all = anyone signed in; dm = the two people; project = whoever can open the project (row-level security decides)
      const canUse = async (scope: string, ref: string) => {
        if (scope === "public" || scope === "all") return true;
        if (scope === "dm") return String(ref || "").split("_").includes(uid);
        if (scope === "project") return !!(await projOf(String(ref || "")));
        return false;
      };
      // the OneDrive sub-folder a file of this scope/ref/kind must live in (checked again when the upload is registered)
      const subFor = async (scope: string, ref: string, kind: string) => {
        if (scope === "project") { const p = await projOf(ref); return "Projects/" + safe(p?.data?.name || ref) + " [" + ref.slice(-6) + "]/" + (kind === "poster" ? "Poster" : kind === "rvc" ? "Review attachments" : "Files"); }
        if (scope === "dm") return "Direct messages/" + ref.split("_").map((x) => x.slice(0, 8)).join("-");
        if (scope === "all") return "Team/" + (kind === "avatar" ? "Avatars" : "Shared");
        return "Brand";
      };
      const writeIndex = async (at: string) => {
        const { data: rows } = await adm.from("media_assets").select("*").order("ts", { ascending: true }).limit(5000);
        const pids = [...new Set((rows || []).filter((r: any) => r.scope === "project").map((r: any) => r.ref))];
        const names = new Map<string, string>();
        if (pids.length) for (const x of (await adm.from("projects").select("id,data").in("id", pids)).data || []) names.set(x.id, x.data?.name || x.id);
        const doc = { generated: new Date().toISOString(), note: "Index of the files the Hub keeps in OneDrive. The Hub reads files through this list; do not rename or move files here.", count: (rows || []).length,
          assets: (rows || []).map((r: any) => ({ id: r.id, name: r.name, kind: r.kind, scope: r.scope, project: r.scope === "project" ? names.get(r.ref) || r.ref : undefined, size: r.size, mime: r.mime, by: r.by, at: new Date(Number(r.ts) || 0).toISOString() })) };
        await fetch(G + "/me/drive/root:/" + enc(AROOT + "/_index.json") + ":/content", { method: "PUT", headers: { Authorization: "Bearer " + at, "Content-Type": "application/json" }, body: JSON.stringify(doc, null, 1) });
      };
      if (A === "asset_put_start") {
        const scope = String(b.scope || ""), ref = String(b.ref || ""), kind = safe(b.kind || "file").toLowerCase();
        const name = safe(b.name), size = Number(b.size || 0);
        if (!SCOPES.includes(scope) || !name || !(size > 0) || size > 50 * 1048576) return json({ error: "file not accepted" }, 400);
        if (BADEXT.test(name)) return json({ error: "this file type isn’t allowed" }, 400);
        if (scope === "public" && !isOwner) return json({ error: "owner only" }, 403);
        if (!(await canUse(scope, ref))) return json({ error: "no access" }, 403);
        const sub = await subFor(scope, ref, kind);
        const at = await accessToken();
        const r = await gj(at, "/me/drive/root:/" + enc(AROOT + "/" + sub + "/" + name) + ":/createUploadSession", { method: "POST", body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": "rename" } }) });
        if (!r.j?.uploadUrl) return oops("asset_put_start", r.j?.error, "could not start the upload (" + r.s + ")");
        return json({ uploadUrl: r.j.uploadUrl });
      }
      if (A === "asset_put_done") {
        const scope = String(b.scope || ""), ref = String(b.ref || ""), kind = safe(b.kind || "file").toLowerCase();
        if (!SCOPES.includes(scope)) return json({ error: "file not accepted" }, 400);
        if (scope === "public" && !isOwner) return json({ error: "owner only" }, 403);
        if (!(await canUse(scope, ref))) return json({ error: "no access" }, 403);
        const at = await accessToken();
        const it = await gj(at, "/me/drive/items/" + encodeURIComponent(String(b.item_id)) + "?$select=id,name,size,parentReference,file");
        const pp = decodeURIComponent(String(it.j?.parentReference?.path || ""));
        if (!it.j?.id || !pp.includes("/" + AROOT + "/")) return json({ error: "file not found in the Hub folder" }, 400);
        // the file must sit in the folder its scope maps to, so a project upload can't be registered as a shared one
        const want = "/" + AROOT + "/" + (await subFor(scope, ref, kind));
        if (!(pp.endsWith(want) || pp.endsWith(want + "/"))) return json({ error: "file is in the wrong folder for this use" }, 400);
        // one registration per file
        const dup = await adm.from("media_assets").select("id").eq("item_id", it.j.id).limit(1);
        if ((dup.data || []).length) return json({ error: "file already saved" }, 409);
        const mt = String(b.mime || "");
        const mime = /^[\w.+-]{1,100}\/[\w.+-]{1,150}$/.test(mt) ? mt : String(it.j.file?.mimeType || "application/octet-stream");
        const row = { id: rid("ast_"), item_id: it.j.id, name: it.j.name, mime, size: it.j.size || 0, scope, ref: ref || null, kind, by: uid, ts: Date.now() };
        const ins = await adm.from("media_assets").insert(row);
        if (ins.error) return oops("asset_put_done", ins.error.message, "could not save the file");
        if (Date.now() - LASTIDX > 600000) { LASTIDX = Date.now(); try { await writeIndex(at); } catch (e) { console.error("hub-media index", e); } }
        return json({ asset: { id: row.id, name: row.name, mime, size: row.size } });
      }
      if (A === "asset_urls") {
        const ids = (Array.isArray(b.ids) ? b.ids : []).map(String).slice(0, 80);
        if (!ids.length) return json({ urls: {} });
        const { data: rows } = await adm.from("media_assets").select("id,item_id,scope,ref").in("id", ids);
        const out: Record<string, { url: string; exp: number }> = {};
        const pc = new Map<string, Promise<boolean>>();
        let at = "";
        await Promise.all((rows || []).map(async (row: any) => {
          const k = row.scope + "|" + row.ref;
          if (!pc.has(k)) pc.set(k, canUse(row.scope, String(row.ref || "")));
          if (!(await pc.get(k))) return;
          const hit = DLC.get(String(row.item_id));
          if (hit && hit.exp > Date.now() + 300000) { out[row.id] = hit; return; }
          if (!at) at = await accessToken();
          const r = await gj(at, "/me/drive/items/" + row.item_id + "?select=id,@microsoft.graph.downloadUrl");
          const dl = r.j?.["@microsoft.graph.downloadUrl"];
          if (!dl) return;
          const v = { url: dl as string, exp: Date.now() + 45 * 60000 };
          DLC.set(String(row.item_id), v); out[row.id] = v;
        }));
        return json({ urls: out });
      }
      if (A === "asset_delete") {
        const ids = (Array.isArray(b.ids) ? b.ids : [b.id]).map(String).filter(Boolean).slice(0, 200);
        const at = await accessToken();
        let n = 0;
        for (const id of ids) {
          const row = (await adm.from("media_assets").select("*").eq("id", id).maybeSingle()).data;
          if (!row) continue;
          const ok = isOwner || row.by === uid || (row.scope === "project" && isMgr(await projOf(String(row.ref || ""))));
          if (!ok) return json({ error: "not allowed" }, 403);
          await gj(at, "/me/drive/items/" + row.item_id, { method: "DELETE" });
          await adm.from("media_assets").delete().eq("id", id); DLC.delete(String(row.item_id)); n++;
        }
        return json({ ok: true, removed: n });
      }
      if (A === "asset_index") {
        if (!isOwner) return json({ error: "owner only" }, 403);
        await writeIndex(await accessToken());
        return json({ ok: true });
      }
      return json({ error: "unknown action" }, 400);
    }

    // ---- main owner only: link the studio OneDrive account ----
    if (["link_start", "link_poll"].includes(A)) {
      if (!isOwner) return json({ error: "owner only" }, 403);
      const mo = await me.rpc("is_main_owner");
      if (mo.error || mo.data !== true) {
        // if no studio (founder) account exists at all, or the check is not installed, any owner may still link
        const f = mo.error ? null : await adm.from("profiles").select("id").eq("role", "owner").eq("job", "founder").limit(1);
        if (f && (f.error || f.data?.length)) return json({ error: "only the studio account can connect storage" }, 403);
      }
    }
    if (A === "link_start") {
      const r = await fetch("https://login.microsoftonline.com/" + TID + "/oauth2/v2.0/devicecode", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form({ client_id: CID, scope: SCOPE }) });
      const d = await r.json();
      if (!d.device_code) return oops("link_start", d, "could not start the connection", 502);
      return json({ device_code: d.device_code, user_code: d.user_code, verification_uri: d.verification_uri, expires_in: d.expires_in, interval: d.interval });
    }
    if (A === "link_poll") {
      const r = await fetch(TOK, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form({ client_id: CID, grant_type: "urn:ietf:params:oauth:grant-type:device_code", device_code: String(b.device_code || "") }) });
      const t = await r.json();
      if (t.error === "authorization_pending" || t.error === "slow_down") return json({ pending: true });
      if (!t.access_token || !t.refresh_token) { console.error("hub-media link_poll", t.error, t.error_description); return json({ error: "the sign-in did not complete" }); }
      const g = await (await fetch(G + "/me", { headers: { Authorization: "Bearer " + t.access_token } })).json();
      const before = (await adm.from("media_auth").select("account").eq("id", 1).maybeSingle()).data?.account || "";
      const up = await adm.from("media_auth").upsert({ id: 1, refresh_token: t.refresh_token, account: g.userPrincipalName || g.mail || "", updated_at: new Date().toISOString() });
      if (up.error) { console.error("hub-media link save", up.error.message); return json({ error: "save failed" }); }
      TOKC = null; DLC.clear();
      console.warn("hub-media storage linked by", uid, "account", g.userPrincipalName || g.mail || "", "previous", before);
      return json({ ok: true, account: g.userPrincipalName || g.mail });
    }
    if (!inh && !["url", "urls", "thumbs", "warm"].includes(A)) return json({ error: "not allowed" }, 403);
    if (A === "status") {
      const { data } = await adm.from("media_auth").select("account").eq("id", 1).maybeSingle();
      return json({ linked: !!data, account: isOwner ? data?.account || null : null });
    }

    if (A === "ensure_project") {
      const p = await projOf(b.project_id); if (!p) return json({ error: "no access to this project" }, 403);
      await ensureProj(p.id, p.data?.name || p.id, await accessToken());
      return json({ ok: true });
    }

    // ---- Media Flow: each project's saved sync projects (day/episode/segment), shared via OneDrive —
    // one small JSON file per Hub project, so whoever can open the project sees the same list from any Mac.
    // No Supabase table: the file's bytes on OneDrive are the only copy, same as every other Hub file.
    const MFROOT = AROOT + "/Media Flow";
    const mfPath = (p: any) => MFROOT + "/" + safe(p?.data?.name || p.id) + " [" + p.id.slice(-6) + "]/sync-projects.json";
    async function mfList(p: any, at: string): Promise<any[]> {
      const r = await fetch(G + "/me/drive/root:/" + enc(mfPath(p)) + ":/content", { headers: { Authorization: "Bearer " + at } });
      if (r.status === 404) return [];
      if (!r.ok) throw new Shown("could not read the sync projects (" + r.status + ")");
      try { const j = await r.json(); return Array.isArray(j) ? j : []; } catch { return []; }
    }
    async function mfSave(p: any, at: string, rows: unknown[]) {
      const r = await fetch(G + "/me/drive/root:/" + enc(mfPath(p)) + ":/content", { method: "PUT", headers: { Authorization: "Bearer " + at, "Content-Type": "application/json" }, body: JSON.stringify(rows) });
      if (!r.ok) throw new Shown("could not save the sync projects (" + r.status + ")");
    }
    if (A === "mf_sync_list") {
      const p = await projOf(b.project_id); if (!p) return json({ error: "no access to this project" }, 403);
      return json({ projects: await mfList(p, await accessToken()) });
    }
    if (A === "mf_sync_put") {
      const p = await projOf(b.project_id); if (!p) return json({ error: "no access to this project" }, 403);
      const row = b.project && typeof b.project === "object" ? b.project as Record<string, unknown> : null;
      if (!row || typeof row.id !== "string" || !row.id || typeof row.name !== "string" || !row.name.trim()) return json({ error: "bad sync project" }, 400);
      const at = await accessToken();
      const rows = await mfList(p, at);
      const saved = { ...row, hubID: p.id, hubName: p.data?.name || p.id, updated: new Date().toISOString() };
      const i = rows.findIndex((x: any) => x.id === row.id);
      if (i >= 0) rows[i] = saved; else rows.push(saved);
      await mfSave(p, at, rows);
      return json({ ok: true, project: saved });
    }
    if (A === "mf_sync_delete") {
      const p = await projOf(b.project_id); if (!p) return json({ error: "no access to this project" }, 403);
      const id = String(b.id || ""); if (!id) return json({ error: "id needed" }, 400);
      const at = await accessToken();
      const rows = await mfList(p, at);
      const left = rows.filter((x: any) => x.id !== id);
      await mfSave(p, at, left);
      return json({ ok: true, removed: left.length !== rows.length });
    }

    // ---- uploads ----
    if (A === "upload_start") {
      const p = await projOf(b.project_id); if (!p) return json({ error: "no access to this project" }, 403);
      const at = await accessToken(); const folder = await ensureProj(p.id, p.data?.name || p.id, at);
      const fname = safe(b.name);
      const r = await gj(at, "/me/drive/items/" + folder + ":/" + encodeURIComponent(fname) + ":/createUploadSession", { method: "POST", body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": "rename" } }) });
      if (!r.j?.uploadUrl) return oops("upload_start", r.j?.error, "could not start the upload (" + r.s + ")");
      return json({ uploadUrl: r.j.uploadUrl });
    }
    if (A === "upload_done") {
      const p = await projOf(b.project_id); if (!p) return json({ error: "no access to this project" }, 403);
      const at = await accessToken(); const folder = await ensureProj(p.id, p.data?.name || p.id, at);
      const it = await gj(at, "/me/drive/items/" + encodeURIComponent(String(b.item_id)) + "?$select=id,name,size,parentReference,file");
      if (!it.j?.id || it.j.parentReference?.id !== folder) return json({ error: "file not found in the project folder" }, 400);
      let inheritSt: string | null = null; let group = String(b.group_id || ""); let ver = 1; let fid: string | null = b.folder_id ? String(b.folder_id) : null;
      // one OneDrive item = one library entry: an item that is already listed cannot be registered again
      const dup = await adm.from("media_files").select("id").eq("item_id", it.j.id).limit(1);
      if (dup.error) return oops("upload_done lookup", dup.error.message, "could not save the file");
      if (dup.data?.length) return json({ error: "this file is already in the library" }, 400);
      if (group) {
        // a new version may only be added to a clip the caller can open
        if (!(await me.from("media_files").select("id").eq("group_id", group).eq("project_id", p.id).limit(1)).data?.length) return json({ error: "unknown file group" }, 400);
        const { data: last } = await adm.from("media_files").select("ver,folder_id,status").eq("group_id", group).eq("project_id", p.id).order("ver", { ascending: false }).limit(1);
        if (!last?.length) return json({ error: "unknown file group" }, 400);
        ver = (last[0].ver || 0) + 1; fid = last[0].folder_id; inheritSt = ["approved", "changes"].includes(last[0].status) ? "review" : (last[0].status || null);
      } else if (fid) {
        const ok = (await me.from("media_folders").select("id").eq("id", fid).eq("project_id", p.id).maybeSingle()).data;
        if (!ok) return json({ error: "folder not available" }, 403);
      }
      const mimeOf = (v: unknown) => /^[\w.+-]{1,100}\/[\w.+-]{1,150}$/.test(String(v || "")) ? String(v) : "";
      const id = rid("mf_"); if (!group) group = id;
      const row = { id, project_id: p.id, folder_id: fid, group_id: group, ver, name: it.j.name, item_id: it.j.id, mime: mimeOf(b.mime) || mimeOf(it.j.file?.mimeType), size: it.j.size || 0, status: inheritSt, by: uid, ts: Date.now() };
      const ins = await adm.from("media_files").insert(row);
      if (ins.error) return oops("upload_done insert", ins.error.message, "could not save the file");
      return json({ file: row });
    }
    // keep the function and the Microsoft token warm (called when the Hub opens)
    if (A === "warm") { try { await accessToken(); } catch { /* not linked */ } return json({ ok: true }); }
    // many short-lived play links in one call — the Hub asks for every clip on screen up front
    if (A === "urls" || A === "thumbs") {
      const ids = (Array.isArray(b.file_ids) ? b.file_ids : []).map(String).slice(0, 60);
      if (!ids.length) return json({ urls: {} });
      const [{ data: rows }, { data: mine }] = await Promise.all([
        adm.from("media_files").select("id,item_id,project_id,mime").in("id", ids),
        me.from("media_files").select("id").in("id", ids),
      ]);
      const seen = new Set((mine || []).map((x: any) => x.id));
      const pcache = new Map<string, any>();
      const out: Record<string, { url: string; exp: number }> = {};
      let at = "";
      await Promise.all((rows || []).map(async (row: any) => {
        let ok = seen.has(row.id);
        // being a preview recipient grants access only to people outside the in-house team (clients, partners,
        // freelancers); in-house staff follow the folder access lists, like the library does
        if (!ok && !inh) {
          if (!pcache.has(row.project_id)) pcache.set(row.project_id, projOf(row.project_id));
          const p = await pcache.get(row.project_id);
          const pv = (p?.data?.previews || []) as any[];
          ok = !!p && pv.some((v) => v.show !== false && Array.isArray(v.to) && v.to.includes(uid) && (v.vers || []).some((x: any) => x.fid === row.id));
        }
        if (!ok) return;
        if (A === "thumbs") {
          // OneDrive's own ready-made picture of the file: a few KB instead of downloading the video itself
          let t = TH.get(String(row.item_id));
          if (!t || t.exp < Date.now()) {
            if (!at) at = await accessToken();
            const r = await gj(at, "/me/drive/items/" + row.item_id + "?select=id,video&$expand=thumbnails");
            const url = r.j?.thumbnails?.[0]?.large?.url;
            if (!url) return;
            t = { url: url as string, dur: Number(r.j?.video?.duration || 0) / 1000, exp: Date.now() + 30 * 60000 };
            TH.set(String(row.item_id), t);
          }
          out[row.id] = t;
          return;
        }
        if (PROXY && isMedia(row.mime)) { out[row.id] = await mint(row.id, uid); return; }
        const hit = DLC.get(String(row.item_id));
        if (hit && hit.exp > Date.now() + 300000) { out[row.id] = hit; return; }
        if (!at) at = await accessToken();
        const r = await gj(at, "/me/drive/items/" + row.item_id + "?select=id,@microsoft.graph.downloadUrl");
        const dl = r.j?.["@microsoft.graph.downloadUrl"];
        if (!dl) return;
        const v = { url: dl as string, exp: Date.now() + 45 * 60000 };
        DLC.set(String(row.item_id), v);
        out[row.id] = v;
      }));
      return json({ urls: out });
    }
    if (A === "url") {
      const row = (await adm.from("media_files").select("*").eq("id", String(b.file_id || "")).maybeSingle()).data;
      if (!row) return json({ error: "file not found" }, 404);
      let ok = !!(await me.from("media_files").select("id").eq("id", row.id).maybeSingle()).data;
      if (!ok && !inh) {
        const p = await projOf(row.project_id);
        const pv = (p?.data?.previews || []) as any[];
        ok = !!p && pv.some((v) => v.show !== false && (Array.isArray(v.to) && v.to.includes(uid)) && (v.vers || []).some((x: any) => x.fid === row.id));
      }
      if (!ok) return json({ error: "no access" }, 403);
      if (PROXY && isMedia(row.mime)) return json(await mint(row.id, uid));
      const hit = DLC.get(String(row.item_id));
      if (hit && hit.exp > Date.now() + 300000) return json({ url: hit.url, exp: hit.exp });
      const at = await accessToken();
      const r = await gj(at, "/me/drive/items/" + row.item_id + "?select=id,@microsoft.graph.downloadUrl");
      const dl = r.j?.["@microsoft.graph.downloadUrl"];
      if (!dl) return oops("url", r.j?.error, "file unavailable (" + r.s + ")");
      const exp = Date.now() + 45 * 60000;
      DLC.set(String(row.item_id), { url: dl, exp });
      return json({ url: dl, exp });
    }
    if (A === "file_delete") {
      const row = (await adm.from("media_files").select("*").eq("id", String(b.id || "")).maybeSingle()).data;
      if (!row) return json({ ok: true });
      const p = await projOf(row.project_id);
      if (!p || !canEdit(row, p)) return json({ error: "only the producer, the General Manager or the owner can delete" }, 403);
      const at = await accessToken();
      await gj(at, "/me/drive/items/" + row.item_id, { method: "DELETE" });
      await adm.from("media_files").delete().eq("id", row.id);
      const left = await adm.from("media_files").select("id").eq("group_id", row.group_id).limit(1);
      if (!left.data?.length) await adm.from("media_mirrors").delete().eq("group_id", row.group_id);
      return json({ ok: true });
    }
    if (A === "file_move") {
      const row = (await me.from("media_files").select("id,project_id,group_id").eq("id", String(b.id || "")).maybeSingle()).data;
      if (!row) return json({ error: "file not found" }, 404);
      if (!isMgr(await projOf(row.project_id))) return json({ error: "only the producer, the General Manager or the owner can move files" }, 403);
      const to = b.folder_id ? String(b.folder_id) : null;
      if (to && !(await me.from("media_folders").select("id").eq("id", to).eq("project_id", row.project_id).maybeSingle()).data) return json({ error: "folder not available" }, 403);
      await adm.from("media_files").update({ folder_id: to }).eq("group_id", row.group_id);
      return json({ ok: true });
    }

    if (A === "file_rename") {
      const row = (await me.from("media_files").select("id,project_id,group_id").eq("id", String(b.id || "")).maybeSingle()).data;
      if (!row) return json({ error: "file not found" }, 404);
      if (!isMgr(await projOf(row.project_id))) return json({ error: "only the producer, the General Manager or the owner can rename" }, 403);
      const nm = safe(b.name); if (!nm) return json({ error: "name needed" }, 400);
      await adm.from("media_files").update({ name: nm }).eq("group_id", row.group_id);
      return json({ ok: true, name: nm });
    }

    if (A === "file_status") {
      const gid = String(b.group_id || "");
      const row = (await adm.from("media_files").select("project_id,status").eq("group_id", gid).order("ver", { ascending: false }).limit(1)).data?.[0];
      if (!row) return json({ error: "file not found" }, 404);
      const p = await projOf(row.project_id); if (!p) return json({ error: "no access" }, 403);
      const mg = isMgr(p);
      const pv = ((p.data?.previews || []) as any[]).find((v) => v.gid === gid);
      const recip = !!pv && pv.show !== false && Array.isArray(pv.to) && pv.to.includes(uid) && !inh;
      const seen = !!(await me.from("media_files").select("id").eq("group_id", gid).limit(1)).data?.length;
      const can = mg || recip || (!inh && seen);
      const opts = mg ? ["", "wip", "review", "changes", "approved"] : ["review", "changes", "approved"];
      if (b.status === undefined) { if (!(can || seen)) return json({ error: "no access" }, 403); return json({ status: row.status || "", can, opts: can ? opts : [] }); }
      if (!can) return json({ error: "only the producer, the General Manager, the owner or the client with access can change the status" }, 403);
      const stv = String(b.status || ""); if (!opts.includes(stv)) return json({ error: "not allowed" }, 400);
      await adm.from("media_files").update({ status: stv || null }).eq("group_id", gid);
      return json({ ok: true, status: stv });
    }
    // ---- versions, mirrors ----
    const mgrOf = async (pid: string) => { const p = await projOf(pid); return p && isMgr(p) ? p : null; };
    if (A === "file_as_version") {
      const src = (await adm.from("media_files").select("*").eq("id", String(b.id || "")).maybeSingle()).data;
      if (!src) return json({ error: "file not found" }, 404);
      if (!(await mgrOf(src.project_id))) return json({ error: "only the producer, the General Manager or the owner can do this" }, 403);
      const tg = String(b.target_group || "");
      if (!tg || tg === src.group_id) return json({ error: "pick a different clip" }, 400);
      const { data: tv } = await adm.from("media_files").select("*").eq("group_id", tg).eq("project_id", src.project_id).order("ver", { ascending: false });
      if (!tv?.length) return json({ error: "target clip not found" }, 404);
      const { data: sv } = await adm.from("media_files").select("*").eq("group_id", src.group_id).order("ver", { ascending: true });
      let n = tv[0].ver || 0;
      for (const r of sv || []) { n += 1; await adm.from("media_files").update({ group_id: tg, folder_id: tv[0].folder_id, ver: n }).eq("id", r.id); }
      await adm.from("media_mirrors").delete().eq("group_id", src.group_id);
      return json({ ok: true });
    }
    if (A === "file_unstack") {
      const row = (await adm.from("media_files").select("*").eq("id", String(b.id || "")).maybeSingle()).data;
      if (!row) return json({ error: "file not found" }, 404);
      if (!(await mgrOf(row.project_id))) return json({ error: "only the producer, the General Manager or the owner can do this" }, 403);
      await adm.from("media_files").update({ group_id: row.id, ver: 1 }).eq("id", row.id);
      return json({ ok: true });
    }
    if (A === "file_mirror" || A === "file_unmirror") {
      const f = (await adm.from("media_files").select("project_id").eq("group_id", String(b.group_id || "")).limit(1)).data?.[0];
      if (!f) return json({ error: "file not found" }, 404);
      if (!(await mgrOf(f.project_id))) return json({ error: "only the producer, the General Manager or the owner can do this" }, 403);
      const fid = String(b.folder_id || "");
      if (A === "file_unmirror") { await adm.from("media_mirrors").delete().eq("group_id", String(b.group_id)).eq("folder_id", fid); return json({ ok: true }); }
      if (!(await adm.from("media_folders").select("id").eq("id", fid).eq("project_id", f.project_id).maybeSingle()).data) return json({ error: "folder not available" }, 403);
      const ins = await adm.from("media_mirrors").upsert({ id: rid("mm_"), project_id: f.project_id, group_id: String(b.group_id), folder_id: fid, by: uid, ts: Date.now() }, { onConflict: "group_id,folder_id" });
      if (ins.error) return oops("file_mirror", ins.error.message, "could not add the mirror");
      return json({ ok: true });
    }

    // ---- virtual folders ----
    if (A === "folder_create") {
      const p = await projOf(b.project_id); if (!p) return json({ error: "no access to this project" }, 403);
      if (!isMgr(p)) return json({ error: "only the producer, the General Manager or the owner can create folders" }, 403);
      const parent = b.parent ? String(b.parent) : null;
      if (parent && !(await me.from("media_folders").select("id").eq("id", parent).eq("project_id", p.id).maybeSingle()).data) return json({ error: "parent not available" }, 403);
      const row = { id: rid("mfd_"), project_id: p.id, parent, name: safe(b.name), access: { users: Array.isArray(b.users) ? b.users.map(String) : [] }, by: uid, ts: Date.now() };
      const ins = await adm.from("media_folders").insert(row);
      if (ins.error) return oops("folder_create", ins.error.message, "could not create the folder");
      return json({ folder: row });
    }
    if (A === "folder_update" || A === "folder_delete") {
      const f = (await adm.from("media_folders").select("*").eq("id", String(b.id || "")).maybeSingle()).data;
      if (!f) return json({ ok: true });
      const p = await projOf(f.project_id);
      if (!p || !canEdit(f, p)) return json({ error: "only the producer, the General Manager or the owner can change folders" }, 403);
      if (A === "folder_update") {
        const patch: Record<string, unknown> = {};
        if (b.name != null) patch.name = safe(b.name);
        if (Array.isArray(b.users)) patch.access = { users: b.users.map(String) };
        if (b.parent !== undefined) {
          const np = b.parent ? String(b.parent) : null; let c = np; let k = 0;
          while (c && k++ < 40) { if (c === f.id) return json({ error: "a folder can’t go inside itself" }, 400); const x = (await adm.from("media_folders").select("parent,project_id").eq("id", c).maybeSingle()).data; if (!x || x.project_id !== f.project_id) return json({ error: "folder not available" }, 403); c = x.parent; }
          patch.parent = np;
        }
        await adm.from("media_folders").update(patch).eq("id", f.id);
      } else {
        await adm.from("media_files").update({ folder_id: f.parent }).eq("folder_id", f.id);
        await adm.from("media_folders").update({ parent: f.parent }).eq("parent", f.id);
        await adm.from("media_folders").delete().eq("id", f.id);
      }
      return json({ ok: true });
    }
    // ---- task files: kept in OneDrive under Tasks/<task id>, removed at final approval ----
    const TROOT = "SCENEDROME HUB Media Storage/Tasks";
    const taskOf = async (tid: string) => (await me.from("tasks").select("id,project_id,assignee,data").eq("id", String(tid || "")).maybeSingle()).data;
    const inTask = (it: any, tid: string) => !!it?.id && decodeURIComponent(String(it.parentReference?.path || "")).endsWith("/" + TROOT + "/" + tid);
    if (A === "task_upload_start") {
      const t = await taskOf(b.task_id); if (!t) return json({ error: "no access to this task" }, 403);
      if (t.data?.closed || t.data?.cancelled) return json({ error: "this task is closed" }, 400);
      const at = await accessToken();
      const r = await gj(at, "/me/drive/root:/" + enc(TROOT + "/" + t.id + "/" + safe(b.name)) + ":/createUploadSession", { method: "POST", body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": "rename" } }) });
      if (!r.j?.uploadUrl) return oops("task_upload_start", r.j?.error, "could not start the upload (" + r.s + ")");
      return json({ uploadUrl: r.j.uploadUrl });
    }
    if (A === "task_upload_done") {
      const t = await taskOf(b.task_id); if (!t) return json({ error: "no access to this task" }, 403);
      const at = await accessToken();
      const it = await gj(at, "/me/drive/items/" + encodeURIComponent(String(b.item_id)));
      if (!inTask(it.j, t.id)) return json({ error: "file not found in the task folder" }, 400);
      return json({ file: { id: rid("tf_"), item_id: it.j.id, name: it.j.name, size: it.j.size || 0, by: uid, ts: Date.now() } });
    }
    if (A === "task_url") {
      const t = await taskOf(b.task_id); if (!t) return json({ error: "no access to this task" }, 403);
      const at = await accessToken();
      const it = await gj(at, "/me/drive/items/" + encodeURIComponent(String(b.item_id)));
      const dl = it.j?.["@microsoft.graph.downloadUrl"];
      if (!inTask(it.j, t.id) || !dl) return json({ error: "file unavailable" }, 404);
      return json({ url: dl });
    }
    if (A === "task_delete") {
      const t = await taskOf(b.task_id); if (!t) return json({ ok: true });
      const p = await projOf(t.project_id);
      if (!(isOwner || isGM || (p && [p.producer, p.data?.cproducer].includes(uid)) || t.data?.by === uid)) return json({ error: "only the people who approve tasks can remove their files" }, 403);
      const at = await accessToken();
      const f = await gj(at, "/me/drive/root:/" + enc(TROOT + "/" + t.id));
      if (f.j?.id) await gj(at, "/me/drive/items/" + f.j.id, { method: "DELETE" });
      return json({ ok: true, removed: !!f.j?.id });
    }
    return json({ error: "unknown action" }, 400);
  } catch (e) {
    if (e instanceof Shown) return json({ error: e.message }, 500);
    return oops("unhandled", e, "something went wrong — please try again");
  }
});
