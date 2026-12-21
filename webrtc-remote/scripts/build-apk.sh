#!/usr/bin/env bash
# Build, zipalign and sign the Android sender APK.
#
# Required environment (or edit defaults below):
#   REMOTE_TOKEN   access token baked into the APK (defaults to live config.json token)
#   REMOTE_SERVER  control page URL (default https://www.paomian233.com/remote/)
#   ANDROID_HOME   Android SDK path
#   GRADLE_BIN     gradle 8.7 executable
#   KEYSTORE_PROPS keystore.properties (storeFile/storePassword/keyAlias/keyPassword)
#
# Output: webrtc-remote/dist/remote-phone.apk
set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ANDROID_DIR="$REPO_DIR/android"
LIVE_CONFIG="${WEBRTC_REMOTE_CONFIG:-/srv/wxbot/workspace/webrtc-remote/config.json}"
export ANDROID_HOME="${ANDROID_HOME:-/srv/wxbot/workspace/android-sdk}"
export ANDROID_USER_HOME="${ANDROID_USER_HOME:-/srv/wxbot/workspace/.android}"
export GRADLE_USER_HOME="${GRADLE_USER_HOME:-/srv/wxbot/workspace/.gradle}"
GRADLE_BIN="${GRADLE_BIN:-/srv/wxbot/workspace/gradle-8.7/bin/gradle}"
KEYSTORE_PROPS="${KEYSTORE_PROPS:-/srv/wxbot/workspace/webrtc-remote/signing/keystore.properties}"
REMOTE_SERVER="${REMOTE_SERVER:-https://www.paomian233.com/remote/}"

if [ -z "${REMOTE_TOKEN:-}" ]; then
  REMOTE_TOKEN="$(python3 - "$LIVE_CONFIG" <<'PY'
import json, sys
print(json.load(open(sys.argv[1]))["token"])
PY
)"
fi

cd "$ANDROID_DIR"
"$GRADLE_BIN" --no-daemon --console=plain \
  -PRemoteToken="$REMOTE_TOKEN" -PRemoteServer="$REMOTE_SERVER" assembleRelease

BUILD_TOOLS="$ANDROID_HOME/build-tools/34.0.0"
SRC="$ANDROID_DIR/app/build/outputs/apk/release/app-release-unsigned.apk"
OUT_DIR="$REPO_DIR/dist"
mkdir -p "$OUT_DIR"
"$BUILD_TOOLS/zipalign" -f -p 4 "$SRC" "$OUT_DIR/remote-aligned.apk"

KS_FILE="$(grep '^storeFile=' "$KEYSTORE_PROPS" | cut -d= -f2-)"
KS_PASS="$(grep '^storePassword=' "$KEYSTORE_PROPS" | cut -d= -f2-)"
KEY_ALIAS="$(grep '^keyAlias=' "$KEYSTORE_PROPS" | cut -d= -f2-)"
KEY_PASS="$(grep '^keyPassword=' "$KEYSTORE_PROPS" | cut -d= -f2-)"

"$BUILD_TOOLS/apksigner" sign \
  --ks "$KS_FILE" --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KS_PASS" --key-pass "pass:$KEY_PASS" \
  --out "$OUT_DIR/remote-phone.apk" "$OUT_DIR/remote-aligned.apk"
rm -f "$OUT_DIR/remote-aligned.apk"
"$BUILD_TOOLS/apksigner" verify --print-certs "$OUT_DIR/remote-phone.apk"
ls -lh "$OUT_DIR/remote-phone.apk"
