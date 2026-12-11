#!/bin/bash
# Headless screenshot of a page, with the browser console printed.
# Never opens a window and never touches your own Chrome profile.
#   tools/shot.sh <url> <out.png> [width] [height] [wait-ms]
set -euo pipefail
URL="$1"; OUT="$2"; W="${3:-1600}"; H="${4:-900}"; WAIT="${5:-6000}"
# Guard: several ports on this Mac belong to other live services. Make sure the
# URL really points at a python http.server (yours) before taking a picture of it.
PORT="$(echo "$URL" | sed -nE 's#^https?://[^/:]+:([0-9]+).*#\1#p')"
if [ -n "$PORT" ]; then
  LPID="$(lsof -nP -iTCP:"$PORT" -sTCP:LISTEN -t 2>/dev/null | head -1 || true)"
  if [ -z "$LPID" ]; then echo "shot.sh: nothing is listening on port $PORT" >&2; exit 3; fi
  if ! ps -o command= -p "$LPID" | grep -q 'http.server'; then
    echo "shot.sh: port $PORT belongs to ANOTHER LIVE SERVICE on this Mac (pid $LPID), not your file server. Do NOT stop it. Ports 8765 and 8771-8773 are taken. Serve on a free port instead (globe 4171, sky 4172, shell 4173, anything else 4174-4179) and use that port in every URL." >&2
    exit 3
  fi
fi
BIN="${HEADLESS_CHROME:-$(ls -d "$HOME"/Library/Caches/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-mac-arm64/chrome-headless-shell 2>/dev/null | sort | tail -1)}"
[ -x "$BIN" ] || { echo "no headless browser found; set HEADLESS_CHROME" >&2; exit 2; }
PROFILE="$(mktemp -d)"
trap 'rm -rf "$PROFILE"' EXIT
"$BIN" --user-data-dir="$PROFILE" --no-first-run --hide-scrollbars \
  --use-angle=metal --enable-gpu --ignore-gpu-blocklist --enable-unsafe-swiftshader \
  --window-size="$W,$H" --virtual-time-budget="$WAIT" --run-all-compositor-stages-before-draw \
  --enable-logging=stderr --v=0 --screenshot="$OUT" "$URL" 2>&1 \
  | grep -E 'CONSOLE|ERROR:.*(gl|GL|shader)|Uncaught' | sed -E 's/^\[[^]]*\] ?//' || true
[ -s "$OUT" ] && echo "wrote $OUT"
