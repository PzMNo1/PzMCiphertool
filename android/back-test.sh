#!/usr/bin/env bash
# Mobile back-navigation check: the history drawer and a history-opened chat
# must form a back stack, so the Android back key returns to the panel instead
# of finishing the activity.
set -uo pipefail

OUT="artifact"
mkdir -p "$OUT"

PID=$(timeout 20 adb shell pidof com.pzmn.paomiantool | tr -d '\r' || true)
if [ -z "$PID" ]; then
  echo "back_test=no_process" | tee "$OUT/back-test.txt"
  exit 1
fi

timeout 10 adb forward --remove tcp:9222 >/dev/null 2>&1 || true
timeout 10 adb forward tcp:9222 "localabstract:webview_devtools_remote_$PID" >/dev/null 2>&1 || true
python3 -m pip install --quiet websocket-client >/dev/null 2>&1 || true

python3 - "$OUT" <<'PY'
import json
import subprocess
import sys
import time
import urllib.request

import websocket

out = sys.argv[1]


def focus():
    text = subprocess.run(['adb', 'shell', 'dumpsys', 'window'], capture_output=True, text=True).stdout
    return next((line.strip() for line in text.splitlines() if 'mCurrentFocus' in line or 'mFocusedApp' in line), '')


pages = json.load(urllib.request.urlopen('http://127.0.0.1:9222/json/list', timeout=10))
page = next((item for item in pages if 'paomian233.com' in item.get('url', '')), None)
if page is None:
    print('back_test=no_devtools_page')
    sys.exit(2)

ws = websocket.create_connection(page["webSocketDebuggerUrl"], timeout=20, suppress_origin=True)
seq = 0


def evaluate(expression):
    global seq
    seq += 1
    ws.send(json.dumps({
        'id': seq,
        'method': 'Runtime.evaluate',
        'params': {'expression': expression, 'returnByValue': True, 'awaitPromise': True},
    }))
    while True:
        message = json.loads(ws.recv())
        if message.get('id') == seq:
            if 'exceptionDetails' in message.get('result', {}):
                return None
            return message['result']['result'].get('value')


def state():
    raw = evaluate(
        "JSON.stringify({"
        "panel:!!document.querySelector('.chat-sidebar.active'),"
        "app:!!document.querySelector('#damoxing-content'),"
        "layer:(history.state&&history.state.pzmAgentNavLayer)||'',"
        "url:location.href,"
        "items:document.querySelectorAll('#chat-history-list .history-item').length"
        "})"
    )
    return json.loads(raw) if raw else None


def shot(name):
    subprocess.run(f'adb exec-out screencap -p > {out}/{name}', shell=True)


def press_back():
    subprocess.run(['adb', 'shell', 'input', 'keyevent', '4'])


def app_alive(value):
    return bool(value and value.get('app') and 'paomian233.com' in value.get('url', ''))


for _ in range(25):
    current = state()
    if current and current.get('items', 0) > 0:
        break
    time.sleep(1)
print('back_start', json.dumps(current, ensure_ascii=False))
shot('back-01-start.png')

evaluate("document.querySelector('#sidebar-toggle').click()")
time.sleep(0.6)
panel_open = state()
print('back_panel_open', json.dumps(panel_open, ensure_ascii=False))
shot('back-02-panel.png')

# 1) History panel open -> back closes the panel and keeps the page.
press_back()
time.sleep(1.5)
after_panel = state()
print('back_after_panel_back', json.dumps(after_panel, ensure_ascii=False))
shot('back-03-after-panel-back.png')
case_panel = app_alive(after_panel) and not after_panel.get('panel')

# 2) History panel -> open a past chat -> back returns to the history panel.
if not (state() or {}).get('panel'):
    evaluate("document.querySelector('#sidebar-toggle').click()")
    time.sleep(0.6)
evaluate("document.querySelector('#chat-history-list .history-item').click()")
time.sleep(1.2)
chat_open = state()
print('back_chat_open', json.dumps(chat_open, ensure_ascii=False))
shot('back-04-chat.png')
press_back()
time.sleep(1.5)
after_chat = state()
print('back_after_chat_back', json.dumps(after_chat, ensure_ascii=False))
shot('back-05-after-chat-back.png')
case_chat = app_alive(after_chat) and after_chat.get('panel') is True

focus_text = focus()
print('back_focus', focus_text)
ok = case_panel and case_chat
print('back_case_panel=%s back_case_chat=%s back_test=%s' % (
    case_panel, case_chat, 'pass' if ok else 'fail'))
with open(f'{out}/back-test.txt', 'w', encoding='utf-8') as handle:
    handle.write('case_panel_close=%s\ncase_chat_to_panel=%s\nfocus=%s\n' % (
        case_panel, case_chat, focus_text))
sys.exit(0 if ok else 1)
PY

# probe retry
