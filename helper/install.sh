#!/bin/bash
# SCENEDROME Finder helper: lets the Hub show a file or folder in Finder (highlighted), on NAS or on this Mac.
# Run once per Mac:  curl -fsSL https://hub.scenedrome.com/helper/install.sh | bash
set -e
APP="$HOME/Applications/SceneDrome Finder.app"
SUP="$HOME/Library/Application Support/SceneDrome"
mkdir -p "$HOME/Applications" "$SUP"

cat > "$SUP/reveal.sh" <<'SH'
#!/bin/bash
u="$1"
dec(){ printf '%s' "$1" | perl -pe 's/%([0-9A-Fa-f]{2})/chr(hex($1))/eg'; }
note(){ osascript -e 'on run a' -e 'display notification (item 1 of a) with title "SCENEDROME"' -e 'end run' "$1" >/dev/null 2>&1; }
case "$u" in scenedrome://ping*) note "Finder helper is ready"; exit 0;; esac
q="${u#*\?}"; p=""; s=""
IFS='&' read -ra kv <<< "$q"
for x in "${kv[@]}"; do case "$x" in p=*) p="$(dec "${x#p=}")";; s=*) s="$(dec "${x#s=}")";; esac; done
[ -z "$p" ] && exit 0
if [[ "$p" == /Volumes/* ]]; then
  share="${p#/Volumes/}"; share="${share%%/*}"; rest="${p#/Volumes/$share}"
  find_mount(){ for d in "/Volumes/$share" "/Volumes/$share"-*; do [ -d "$d" ] && { echo "$d"; return; }; done; }
  m="$(find_mount)"
  if [ -z "$m" ] && [ -n "$s" ]; then
    osascript -e 'on run a' -e 'mount volume (item 1 of a)' -e 'end run' "$s" >/dev/null 2>&1 || open "$s"
    for i in 1 2 3 4 5 6 7 8 9 10; do m="$(find_mount)"; [ -n "$m" ] && break; sleep 1; done
  fi
  [ -n "$m" ] && p="$m$rest"
fi
if [ -d "$p" ]; then open "$p"; exit 0; fi
if [ -e "$p" ]; then open -R "$p"; exit 0; fi
t="$p"; while [ ! -e "$t" ] && [ "$t" != "/" ] && [ -n "$t" ]; do t="$(dirname "$t")"; done
if [ -d "$t" ] && [ "$t" != "/" ] && [ "$t" != "/Volumes" ]; then note "File not found, opened its folder"; open "$t"; else note "Not found: $(basename "$p")"; fi
SH
chmod +x "$SUP/reveal.sh"

TMP="$(mktemp -d)"
cat > "$TMP/h.applescript" <<'AS'
on open location u
	do shell script "/bin/bash " & quoted form of ((POSIX path of (path to home folder)) & "Library/Application Support/SceneDrome/reveal.sh") & " " & quoted form of u & " >/dev/null 2>&1 &"
end open location
on run
	display notification "Finder helper is installed" with title "SCENEDROME"
end run
AS
rm -rf "$APP"
osacompile -o "$APP" "$TMP/h.applescript"
P="$APP/Contents/Info.plist"; PB=/usr/libexec/PlistBuddy
$PB -c "Set :CFBundleIdentifier com.scenedrome.finderhelper" "$P" 2>/dev/null || $PB -c "Add :CFBundleIdentifier string com.scenedrome.finderhelper" "$P"
$PB -c "Add :LSUIElement bool true" "$P" 2>/dev/null || true
$PB -c "Add :CFBundleURLTypes array" -c "Add :CFBundleURLTypes:0 dict" -c "Add :CFBundleURLTypes:0:CFBundleURLName string SceneDrome Finder" -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes array" -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string scenedrome" "$P"
codesign --force --deep --sign - "$APP" >/dev/null 2>&1 || true
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$APP" >/dev/null 2>&1 || true
rm -rf "$TMP"
open "$APP"
echo "Done. Back in the Hub: Profile > Finder helper > turn on, then press Test."
