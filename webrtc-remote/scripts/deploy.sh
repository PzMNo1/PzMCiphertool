#!/usr/bin/env bash
# Deploy the signaling server + web controller into the runtime directory.
# Keeps the existing config.json and apk/ untouched.
#
# Usage: scripts/deploy.sh [deploy-dir]
#   deploy-dir defaults to $WEBRTC_REMOTE_DEPLOY_DIR or /srv/wxbot/workspace/webrtc-remote
set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DEPLOY_DIR="${1:-${WEBRTC_REMOTE_DEPLOY_DIR:-/srv/wxbot/workspace/webrtc-remote}}"
NODE_BIN="${NODE_BIN:-/srv/wxbot/sa-home/runtime/tools/node-v24.22.3-linux-x64/bin/node}"

mkdir -p "$DEPLOY_DIR/web" "$DEPLOY_DIR/apk"
cp "$REPO_DIR/server/server.js" "$DEPLOY_DIR/server.js"
cp "$REPO_DIR/server/package.json" "$DEPLOY_DIR/package.json"
cp "$REPO_DIR/scripts/watch-controller.sh" "$DEPLOY_DIR/watch-controller.sh"
cp "$REPO_DIR/scripts/watch-cdp.mjs" "$DEPLOY_DIR/watch-cdp.mjs"
chmod +x "$DEPLOY_DIR/watch-controller.sh" "$DEPLOY_DIR/watch-cdp.mjs"

if [ ! -d "$DEPLOY_DIR/node_modules/ws" ]; then
  (cd "$DEPLOY_DIR" && npm install --omit=dev --cache "${TMPDIR:-/tmp}/npmcache" --no-audit --no-fund)
fi

# Mirror web assets (index.html, app.js, style.css, icon.svg, manifest).
rm -rf "$DEPLOY_DIR/web.new"
cp -a "$REPO_DIR/web" "$DEPLOY_DIR/web.new"
rm -rf "$DEPLOY_DIR/web.old"
if [ -d "$DEPLOY_DIR/web" ]; then mv "$DEPLOY_DIR/web" "$DEPLOY_DIR/web.old"; fi
mv "$DEPLOY_DIR/web.new" "$DEPLOY_DIR/web"
rm -rf "$DEPLOY_DIR/web.old"

if [ ! -f "$DEPLOY_DIR/config.json" ]; then
  TOKEN="$(openssl rand -hex 16)"
  TURN_SECRET="$(openssl rand -hex 24)"
  python3 - "$REPO_DIR/server/config.example.json" "$DEPLOY_DIR/config.json" "$TOKEN" "$TURN_SECRET" <<'PY'
import json, sys
cfg = json.load(open(sys.argv[1]))
cfg["token"] = sys.argv[3]
cfg["turn"]["secret"] = sys.argv[4]
cfg["apkPath"] = "apk/remote-phone.apk"
cfg["webDir"] = "web"
json.dump(cfg, open(sys.argv[2], "w"), indent=2, ensure_ascii=False)
open(sys.argv[2], "a").write("\n")
PY
  chmod 600 "$DEPLOY_DIR/config.json"
  echo "Generated $DEPLOY_DIR/config.json (new token + turn secret)."
fi

if [ -f "$REPO_DIR/../dist/remote-phone.apk" ]; then
  cp "$REPO_DIR/../dist/remote-phone.apk" "$DEPLOY_DIR/apk/remote-phone.apk"
  echo "Copied APK to $DEPLOY_DIR/apk/remote-phone.apk"
fi

echo "Deployed to $DEPLOY_DIR"
echo "Health: $("$NODE_BIN" -e "1" 2>/dev/null && echo node-ok || echo node-missing)"
