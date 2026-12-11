#!/bin/bash
# Headless screenshot of a page, with the browser console printed.
# Never opens a window and never touches your own Chrome profile.
#   tools/shot.sh <url> <out.png> [width] [height] [wait-ms]
set -euo pipefail
URL="$1"; OUT="$2"; W="${3:-1600}"; H="${4:-900}"; WAIT="${5:-6000}"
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
