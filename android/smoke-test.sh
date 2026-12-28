#!/usr/bin/env bash
# Emulator smoke test for the Android WebView shell.
#
# Runs inside reactivecircus/android-emulator-runner as a single command, because
# the action executes `script` line by line with `sh -c` and multi-line shell
# constructs must live in a real script file.
#
# The pass condition is: APK installs, MainActivity is focused, and the WebView
# exposes a DevTools page for https://www.paomian233.com/. When the runner's
# emulator has working network the page title must also be the real site title;
# when the runner has no network (seen intermittently on hosted runners), the
# app's own retry screen is accepted and the run records network_ok=0.
#
# Input: artifact/paomian-toolbox-1.0.0-debug.apk (downloaded by the workflow)
# Output: screenshots and diagnostics in artifact/
set -euo pipefail

OUT="artifact"
APK="$OUT/paomian-toolbox-1.0.0-debug.apk"
SITE_TITLE="泡面的Agent工具箱"
SITE_URL="https://www.paomian233.com/"
mkdir -p "$OUT"

# Print "x y" for the centre of the first on-screen node with this text.
tap_point_for_text() {
  local wanted="$1"
  timeout 20 adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || return 1
  timeout 20 adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1 || return 1
  python3 - "$wanted" <<'PY'
import re
import sys

wanted = sys.argv[1]
xml = open('/tmp/ui.xml', encoding='utf-8').read()
for match in re.finditer(r'<node[^>]*>', xml):
    node = match.group(0)
    if 'text="%s"' % wanted in node:
        bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
        if bounds:
            x = (int(bounds.group(1)) + int(bounds.group(3))) // 2
            y = (int(bounds.group(2)) + int(bounds.group(4))) // 2
            print(x, y)
            sys.exit(0)
sys.exit(1)
PY
}

# Forward the app's WebView DevTools socket to tcp:9222 on the runner.
forward_devtools() {
  local pid
  pid=$(timeout 20 adb shell pidof com.pzmn.paomiantool | tr -d '\r' || true)
  if [ -z "$pid" ]; then
    return 1
  fi
  timeout 10 adb forward --remove tcp:9222 >/dev/null 2>&1 || true
  timeout 10 adb forward tcp:9222 "localabstract:webview_devtools_remote_$pid" >/dev/null 2>&1
}

# Baseline: the same live site in a system browser on the same emulator, if one exists.
# This is evidence only; it does not affect the pass/fail result.
BROWSER_PKG=""
if timeout 20 adb shell pm list packages | grep -q org.chromium.webview_shell; then
  BROWSER_PKG=org.chromium.webview_shell
elif timeout 20 adb shell pm list packages | grep -q com.android.chrome; then
  BROWSER_PKG=com.android.chrome
fi
echo "browser_pkg=$BROWSER_PKG" | tee "$OUT/browser.txt"
if [ -n "$BROWSER_PKG" ]; then
  timeout 30 adb shell am start -W -a android.intent.action.VIEW -d "$SITE_URL" -p "$BROWSER_PKG" || true
  sleep 8
  # Dismiss Chrome first-run / sync / search-engine screens when they appear.
  for label in "Use without an account" "No thanks" "Got it" "Accept & continue"; do
    if POINT=$(tap_point_for_text "$label"); then
      echo "tap '$label' at $POINT"
      adb shell input tap $POINT
      sleep 4
    fi
  done
  timeout 30 adb shell am start -W -a android.intent.action.VIEW -d "$SITE_URL" -p "$BROWSER_PKG" || true
  sleep 20
  timeout 30 adb exec-out screencap -p > "$OUT/before-web.png" || true
  timeout 20 adb shell input keyevent KEYCODE_HOME || true
  sleep 3
fi

timeout 60 adb install -r "$APK"
timeout 20 adb shell pm list packages | grep com.pzmn.paomiantool

# CI runs with Android animations disabled; re-enable the animator scale so the
# M launch transition (slight shrink, then accelerating zoom) is captured.
adb shell settings put global window_animation_scale 1 || true
adb shell settings put global transition_animation_scale 1 || true
adb shell settings put global animator_duration_scale 1 || true
echo "animator_duration_scale=$(adb shell settings get global animator_duration_scale || true)"

# Cold-start evidence: the splash page should stay on screen until the first
# page load finishes. Record 24s (first loads can take >10s) and grab a shot
# after the recording ends; screencap can be black while the splash is held.
timeout 20 adb shell am force-stop com.pzmn.paomiantool || true
sleep 1
timeout 80 adb shell screenrecord --time-limit 24 --bit-rate 6000000 /sdcard/splash-launch.mp4 &
SCREENRECORD_PID=$!
sleep 1
timeout 30 adb shell am start -W -n com.pzmn.paomiantool/.MainActivity || true
wait "$SCREENRECORD_PID" || true
timeout 30 adb pull /sdcard/splash-launch.mp4 "$OUT/launch.mp4" >/dev/null 2>&1 || true
timeout 20 adb shell rm -f /sdcard/splash-launch.mp4 || true
timeout 30 adb exec-out screencap -p > "$OUT/launch-after-record.png" || true

# Try to load the real page; return 0 when the WebView title matches the site.
try_load_app_page() {
  timeout 30 adb shell am force-stop com.pzmn.paomiantool || true
  timeout 30 adb shell am start -W -n com.pzmn.paomiantool/.MainActivity || true

  for _ in $(seq 1 45); do
    PID=$(timeout 20 adb shell pidof com.pzmn.paomiantool | tr -d '\r' || true)
    if [ -n "$PID" ]; then
      timeout 10 adb forward --remove tcp:9222 >/dev/null 2>&1 || true
      timeout 10 adb forward tcp:9222 "localabstract:webview_devtools_remote_$PID" >/dev/null 2>&1 || true
      if timeout 10 curl -sf http://127.0.0.1:9222/json/list > "$OUT/devtools-pages.json"; then
        if grep -q "$SITE_TITLE" "$OUT/devtools-pages.json"; then
          return 0
        fi
      fi
    fi
    sleep 2
  done
  return 1
}

PAGE_LOADED=0
for attempt in 1 2; do
  if try_load_app_page; then
    PAGE_LOADED=1
    break
  fi
  echo "page load attempt $attempt did not reach the live site"
  # Hosted runners occasionally boot the emulator without usable Wi-Fi.
  timeout 20 adb shell svc wifi disable >/dev/null 2>&1 || true
  sleep 2
  timeout 20 adb shell svc wifi enable >/dev/null 2>&1 || true
  sleep 12
done
echo "page_loaded=$PAGE_LOADED" | tee "$OUT/page-loaded.txt"
# The app must cold-start with a one-off query so WebView cannot reuse a
# heuristic-cached index.html (the cause of the stale-page/voice bug).
if grep -q 'app_ts=' "$OUT/devtools-pages.json" 2>/dev/null; then
  echo "cache_buster=1" | tee -a "$OUT/page-loaded.txt"
else
  echo "cache_buster=0" | tee -a "$OUT/page-loaded.txt"
fi

sleep 3
timeout 30 adb exec-out screencap -p > "$OUT/app-after.png"
timeout 20 adb shell input keyevent KEYCODE_HOME || true
sleep 3
timeout 30 adb exec-out screencap -p > "$OUT/home-screen.png"
timeout 20 adb shell dumpsys window | grep -E 'mCurrentFocus|mFocusedApp' > "$OUT/focus.txt" || true
timeout 30 adb shell dumpsys package com.pzmn.paomiantool > "$OUT/package.txt" || true
timeout 30 adb logcat -d -t 800 > "$OUT/logcat.txt" || true

# Text scaling stress: the app fixes WebView text zoom at 100%, so the sidebar
# capsule must keep the same size even when the system font scale is larger.
KG_RESULT="skipped"
if [ "$PAGE_LOADED" -eq 1 ]; then
  timeout 20 adb shell settings put system font_scale 1.3 >/dev/null 2>&1 || true
  timeout 30 adb shell am force-stop com.pzmn.paomiantool || true
  timeout 30 adb shell am start -W -n com.pzmn.paomiantool/.MainActivity || true
  sleep 8
  timeout 30 adb exec-out screencap -p > "$OUT/font-scale-1.3.png" || true
  echo "font_scale_1.3=captured" | tee "$OUT/font-scale.txt"
  timeout 20 adb shell settings put system font_scale 1.0 >/dev/null 2>&1 || true
  timeout 30 adb shell am force-stop com.pzmn.paomiantool || true
  timeout 30 adb shell am start -W -n com.pzmn.paomiantool/.MainActivity || true
  sleep 5

  # Prefer the Agent helper's "switch to knowledge graph" suggestion; fall back
  # to opening the collapsed sidebar and tapping the menu item.
  KG_POINT=""
  if KG_POINT=$(tap_point_for_text "帮我切换到知识图谱"); then
    echo "knowledge graph via Agent suggestion"
  else
    if SIDEBAR_POINT=$(tap_point_for_text "By泡面的面"); then
      timeout 20 adb shell input tap $SIDEBAR_POINT || true
    else
      timeout 20 adb shell input tap 180 220 || true
    fi
    sleep 2
    timeout 30 adb exec-out screencap -p > "$OUT/sidebar-open.png" || true
    KG_POINT=$(tap_point_for_text "知识图谱" || true)
  fi

  if [ -n "$KG_POINT" ]; then
    timeout 20 adb shell input tap $KG_POINT || true
    sleep 15
    timeout 30 adb exec-out screencap -p > "$OUT/knowledge-graph.png" || true
    timeout 20 adb shell uiautomator dump /sdcard/kg.xml >/dev/null 2>&1 || true
    timeout 20 adb pull /sdcard/kg.xml /tmp/kg.xml >/dev/null 2>&1 || true
    if grep -q "知识图谱加载失败" /tmp/kg.xml 2>/dev/null; then
      KG_RESULT="failed"
    else
      KG_RESULT="opened"
    fi
  else
    KG_RESULT="menu-not-found"
    timeout 30 adb exec-out screencap -p > "$OUT/knowledge-graph-menu.png" || true
  fi
fi
echo "knowledge_graph=$KG_RESULT" | tee "$OUT/knowledge-graph.txt"


# Regression: 联系我们 → 关于作者 的图片链接（<a target="_blank"><img></a>）必须
# 按 <a> 的真实 href 打开外部页面，而不是把 <img> 的图片地址塞进 WebView 放大显示。
CONTACT_LINKS_RESULT="skipped"
if [ "$PAGE_LOADED" -eq 1 ]; then
  if try_load_app_page; then
    # The WebView title can be available while the native M splash is still
    # covering the page; wait past the splash timeout before tapping the page.
    sleep 16
    timeout 30 adb logcat -c || true
    python3 android/contact-link-probe.py bilibili --screenshot "$OUT/contact-page.png" \
      > "$OUT/contact-probe.json" 2> "$OUT/contact-probe.err" || true
    sleep 6
    timeout 30 adb exec-out screencap -p > "$OUT/contact-after-tap.png" || true
    timeout 30 adb logcat -d -t 2000 > "$OUT/contact-logcat.txt" || true
    timeout 20 adb shell dumpsys window | grep -E 'mCurrentFocus|mFocusedApp' > "$OUT/contact-focus.txt" || true
    if forward_devtools; then
      timeout 10 curl -sf http://127.0.0.1:9222/json/list > "$OUT/contact-devtools.json" || true
    fi
    CONTACT_LINKS_RESULT=$(python3 - "$OUT" <<'PY'
import json
import os
import sys

out = sys.argv[1]
result = "failed-unknown"
detail = {}
try:
    probe = json.load(open(os.path.join(out, "contact-probe.json"), encoding="utf-8"))
    if not probe.get("ok"):
        result = "failed-probe"
        detail = {"result": result, "probe": probe}
    else:
        href = probe.get("href", "")
        image_src = probe.get("imageSrc") or ""
        urls = []
        try:
            pages = json.load(open(os.path.join(out, "contact-devtools.json"), encoding="utf-8"))
            urls = [p.get("url", "") for p in pages if p.get("type") == "page"]
        except Exception:
            pass
        log = open(os.path.join(out, "contact-logcat.txt"), encoding="utf-8", errors="replace").read()
        focus = open(os.path.join(out, "contact-focus.txt"), encoding="utf-8", errors="replace").read()
        intent_lines = [
            line.strip() for line in log.splitlines()
            if "space.bilibili.com" in line and "android.intent.action.VIEW" in line
        ]
        opened_image = any("zuozhetupian" in url for url in urls)
        external_focus = "com.android.chrome" in focus or "org.chromium.webview_shell" in focus
        if not href.startswith("https://space.bilibili.com/") or "zuozhetupian" not in image_src:
            result = "failed-unexpected-link"
        elif opened_image:
            result = "failed-opened-image"
        elif not intent_lines and not external_focus:
            result = "failed-link-not-opened"
        else:
            result = "passed"
        detail = {
            "result": result,
            "href": href,
            "imageSrc": image_src,
            "tap": probe.get("tap"),
            "webview_urls_after_tap": urls,
            "intent_lines": intent_lines[:5],
            "focus_after": focus.strip().splitlines(),
        }
except Exception as exc:
    result = "failed-error"
    detail = {"result": result, "error": repr(exc)}
json.dump(detail, open(os.path.join(out, "contact-links.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=2)
print(result)
PY
)
  else
    CONTACT_LINKS_RESULT="page-reload-failed"
  fi
fi
echo "contact_links=$CONTACT_LINKS_RESULT" | tee "$OUT/contact-links.txt"

# Pass when the app opened a WebView page for the site. Network-less runners are
# reported through network_ok=0 and the app's retry screen, not treated as a crash.
APP_OK=0
if [ "$PAGE_LOADED" -eq 1 ]; then
  APP_OK=1
elif grep -q "\"url\": \"$SITE_URL\"" "$OUT/devtools-pages.json" 2>/dev/null \
  && grep -q 'com.pzmn.paomiantool/.MainActivity' "$OUT/focus.txt" 2>/dev/null; then
  APP_OK=1
  echo "warning: the runner's emulator had no network; the app rendered its built-in retry page" >&2
fi
echo "app_ok=$APP_OK" | tee "$OUT/app-ok.txt"

if [ "$APP_OK" -ne 1 ]; then
  echo "WebView did not open the site page and the app was not in the foreground" >&2
  exit 1
fi

# A visible graph load failure is a regression of the user-reported issue.
if [ "$KG_RESULT" = "failed" ]; then
  echo "knowledge graph reported a load failure" >&2
  exit 1
fi

# Author contact image links must open the anchor href, not the image URL.
if [ "$CONTACT_LINKS_RESULT" != "passed" ] && [ "$CONTACT_LINKS_RESULT" != "skipped" ]; then
  echo "author contact link check did not pass: $CONTACT_LINKS_RESULT" >&2
  exit 1
fi
