#!/usr/bin/env python3
"""Apply the Nov 28 design + performance enhancement pass to index.html and sw.js.

Re-runnable against a fresh copy of the live hub: every replacement asserts it
matched exactly once, so a changed source fails loudly instead of half-patching.
Usage:  python3 tools/apply_enhancements.py   (from the scenedrome-hub folder)
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MARK = 'id="sd-enhance-v1"'


def sub1(src, old, new, label):
    n = src.count(old)
    if n != 1:
        raise SystemExit(f"[{label}] expected 1 match, found {n}")
    return src.replace(old, new)


html = (ROOT / "index.html").read_text(encoding="utf-8")
if MARK in html:
    raise SystemExit("already applied")

# 1) Fonts: brand settings can hold a font as an object ({name: ...}); the hub
#    printed it as "[object Object]", which made Google Fonts answer 400 and
#    left every screen on the Helvetica/Arial fallback. Normalise to a string.
FAM = ("const sdFam=v=>typeof v==='string'?v:(v&&typeof v==='object'?(v.name||v.family||v.label||''):'');"
       "b=Object.assign({},b,{display:sdFam(b.display)||'Montserrat',body:sdFam(b.body)||'Poppins',ui:sdFam(b.ui)});")
html = sub1(html,
            "applyBrand=function(b){b=b||BRAND;const r=document.documentElement.style;['--bg'",
            "applyBrand=function(b){b=b||BRAND;" + FAM + "const r=document.documentElement.style;['--bg'",
            "font-normalise")

# 2) Login: the "••••••••" placeholder looked like a saved password.
html = sub1(html, 'autocomplete="current-password" placeholder="••••••••" required>',
            'autocomplete="current-password" placeholder="Your password" required>', "pw-placeholder")

# 3) Root faint text: #5f7f75 on #03100c was 4.4:1 (below WCAG AA 4.5:1).
html = sub1(html, "--faint:#5f7f75;", "--faint:#7d9b91;", "faint-contrast")

# 4) Performance (resync throttle) intentionally NOT applied: the Nov 18 schema
#    publishes only 14 tables to realtime, while the resync also covers dms,
#    evals, rooms, bookings and others. Confirm the live publication first
#    (see ENHANCEMENTS.md, next steps) before slowing the 55 s safety net.

# 5) Design-system layer + UI fixes, loaded last so it wins the cascade.
CSS = (ROOT / "tools" / "enhance.css").read_text(encoding="utf-8")
JS = (ROOT / "tools" / "enhance.js").read_text(encoding="utf-8")
block = f'<style {MARK}>\n{CSS}\n</style>\n<script id="sd-enhance-js">\n{JS}\n</script>\n'
idx = html.rfind("</body>")
if idx < 0:
    raise SystemExit("no </body>")
html = html[:idx] + block + html[idx:]
(ROOT / "index.html").write_text(html, encoding="utf-8")

# 6) Service worker: network-first could hang on a weak phone signal before
#    falling back. Give navigations 3.5 s, then serve the cached shell.
sw = (ROOT / "sw.js").read_text(encoding="utf-8")
sw = sub1(sw, "const CACHE = 'sd-hub-v9';", "const CACHE = 'sd-hub-v10';", "sw-version")
NAV = """  if (e.request.mode === 'navigate') {
    // fresh Hub when the network answers within 3.5 s, cached shell otherwise
    e.respondWith(new Promise(done => {
      let sent = false; const send = r => { if (!sent && r) { sent = true; done(r); } };
      const t = setTimeout(() => caches.match(e.request).then(c => c || caches.match('./index.html')).then(send), 3500);
      fetch(u.href, { cache: 'no-cache', credentials: 'same-origin' }).then(r => {
        if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); }
        clearTimeout(t); send(r);
      }).catch(() => caches.match(e.request).then(c => c || caches.match('./index.html')).then(c => send(c || Response.error())));
    }));
    return;
  }
"""
sw = sub1(sw, "  e.respondWith((fresh ?", NAV + "  e.respondWith((fresh ?", "sw-timeout")
(ROOT / "sw.js").write_text(sw, encoding="utf-8")
print("applied")
