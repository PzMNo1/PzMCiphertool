#!/usr/bin/env bash
# Runs a headless Chromium control page permanently ("watch mode").
# It keeps one controller connected to the phone so the phone app shows
# "远控已连接" continuously; if a real user opens the controller elsewhere it
# yields, and retakes the connection once that page closes.
set -euo pipefail

DEP="${WEBRTC_REMOTE_DEPLOY_DIR:-/srv/wxbot/workspace/webrtc-remote}"
CONF="$DEP/config.json"
CHROME="${CHROME_BIN:-/srv/wxbot/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell}"
PORT="${CDP_PORT:-9333}"

TOKEN="$(python3 - "$CONF" <<'PY'
import json, sys
print(json.load(open(sys.argv[1]))["token"])
PY
)"

export LD_LIBRARY_PATH="/srv/wxbot/tools/libs/usr/lib/x86_64-linux-gnu:/srv/wxbot/tools/libs/usr/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
export FONTCONFIG_FILE="${FONTCONFIG_FILE:-/srv/wxbot/tools/fonts.conf}"

mkdir -p "$DEP/watch-profile"
exec "$CHROME" \
  --no-sandbox \
  --enable-unsafe-swiftshader \
  --remote-debugging-port="$PORT" \
  --remote-allow-origins='*' \
  --user-data-dir="$DEP/watch-profile" \
  --no-first-run \
  --no-default-browser-check \
  --autoplay-policy=no-user-gesture-required \
  --disable-features=WebRtcHideLocalIpsWithMdns \
  --disable-background-timer-throttling \
  --disable-renderer-backgrounding \
  --disable-backgrounding-occluded-windows \
  --window-size=412,915 \
  "https://www.paomian233.com/remote/#key=${TOKEN}&watch=1"
